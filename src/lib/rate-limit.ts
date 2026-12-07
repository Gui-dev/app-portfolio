export interface RateLimitDecision {
	allowed: boolean;
	limit: number;
	remaining: number;
	resetAt: number; // epoch ms
	retryAfterSeconds: number; // 0 when allowed
}

export interface RateLimiter {
	check(key: string): RateLimitDecision;
}

export interface InMemoryRateLimiterOptions {
	limit: number;
	windowMs: number;
	now?: () => number; // epoch ms, defaults to Date.now
	maxKeys?: number; // defaults to 10_000
}

interface Bucket {
	count: number;
	resetAt: number;
}

const DEFAULT_MAX_KEYS = 10_000;
const MAX_CLIENT_KEY_LENGTH = 64;

function assertInteger(value: number, name: string, min: number): void {
	if (!Number.isInteger(value) || value < min) {
		throw new RangeError(`${name} must be an integer >= ${min}`);
	}
}

/**
 * Fixed-window rate limiter kept in process memory. Each instance enforces its
 * own budget: replicas do not share counters, and a restart resets them.
 */
export function createInMemoryRateLimiter(options: InMemoryRateLimiterOptions): RateLimiter {
	const { limit, windowMs } = options;
	const now = options.now ?? Date.now;
	const maxKeys = options.maxKeys ?? DEFAULT_MAX_KEYS;

	assertInteger(limit, "limit", 1);
	if (!Number.isFinite(windowMs) || windowMs < 1) {
		throw new RangeError("windowMs must be a finite number >= 1");
	}
	assertInteger(maxKeys, "maxKeys", 1);

	const buckets = new Map<string, Bucket>();

	function makeRoom(nowMs: number): void {
		if (buckets.size < maxKeys) return;
		// Drop expired buckets first. If the map is still full of live buckets,
		// evict the oldest inserted key: memory stays bounded at maxKeys, at the
		// cost of resetting that key's window. This is only reachable with more
		// than maxKeys distinct clients in one window.
		for (const [key, bucket] of buckets) {
			if (buckets.size < maxKeys) break;
			if (bucket.resetAt <= nowMs) buckets.delete(key);
		}
		for (const key of buckets.keys()) {
			if (buckets.size < maxKeys) break;
			buckets.delete(key);
		}
	}

	return {
		check(key: string): RateLimitDecision {
			const nowMs = now();
			let bucket = buckets.get(key);
			if (bucket && nowMs >= bucket.resetAt) {
				buckets.delete(key);
				bucket = undefined;
			}
			if (!bucket) {
				makeRoom(nowMs);
				bucket = { count: 0, resetAt: nowMs + windowMs };
				buckets.set(key, bucket);
			}

			if (bucket.count >= limit) {
				return {
					allowed: false,
					limit,
					remaining: 0,
					resetAt: bucket.resetAt,
					retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - nowMs) / 1000)),
				};
			}

			bucket.count += 1;
			return {
				allowed: true,
				limit,
				remaining: limit - bucket.count,
				resetAt: bucket.resetAt,
				retryAfterSeconds: 0,
			};
		},
	};
}

/**
 * Derives the limiter key from proxy-provided forwarding headers. The proxy
 * must overwrite (or sanitize) `x-forwarded-for`; if it only appends, the
 * leftmost entry remains client-controlled. A directly exposed deployment
 * must not trust either header.
 */
export function clientIpFromHeaders(headers: Headers): string {
	const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
	const key = forwarded || headers.get("x-real-ip")?.trim() || "unknown";
	return key.slice(0, MAX_CLIENT_KEY_LENGTH);
}

export function rateLimitHeaders(decision: RateLimitDecision): Record<string, string> {
	return {
		"x-ratelimit-limit": String(decision.limit),
		"x-ratelimit-remaining": String(decision.remaining),
		"x-ratelimit-reset": String(Math.ceil(decision.resetAt / 1000)),
	};
}
