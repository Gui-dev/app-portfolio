import { describe, expect, it } from "vitest";
import { clientIpFromHeaders, createInMemoryRateLimiter, rateLimitHeaders } from "./rate-limit";

describe("createInMemoryRateLimiter", () => {
	it("should allow up to the limit, decrement the budget, then block", () => {
		const now = 1_000;
		const limiter = createInMemoryRateLimiter({
			limit: 3,
			windowMs: 60_000,
			now: () => now,
		});

		expect(limiter.check("203.0.113.7")).toEqual({
			allowed: true,
			limit: 3,
			remaining: 2,
			resetAt: 61_000,
			retryAfterSeconds: 0,
		});
		expect(limiter.check("203.0.113.7")).toMatchObject({ allowed: true, remaining: 1 });
		expect(limiter.check("203.0.113.7")).toMatchObject({ allowed: true, remaining: 0 });

		const blocked = limiter.check("203.0.113.7");
		expect(blocked).toEqual({
			allowed: false,
			limit: 3,
			remaining: 0,
			resetAt: 61_000,
			retryAfterSeconds: 60,
		});
	});

	it("should not extend the window when a request is blocked and allow again at resetAt", () => {
		let now = 0;
		const limiter = createInMemoryRateLimiter({ limit: 1, windowMs: 1_000, now: () => now });

		expect(limiter.check("key")).toMatchObject({ allowed: true, resetAt: 1_000 });

		now = 500;
		expect(limiter.check("key")).toMatchObject({ allowed: false, resetAt: 1_000 });

		now = 999;
		expect(limiter.check("key")).toMatchObject({ allowed: false, resetAt: 1_000 });

		now = 1_000;
		expect(limiter.check("key")).toMatchObject({
			allowed: true,
			remaining: 0,
			resetAt: 2_000,
		});
	});

	it("should keep independent budgets per key", () => {
		const limiter = createInMemoryRateLimiter({ limit: 1, windowMs: 60_000, now: () => 0 });

		expect(limiter.check("a")).toMatchObject({ allowed: true });
		expect(limiter.check("b")).toMatchObject({ allowed: true });
		expect(limiter.check("a")).toMatchObject({ allowed: false });
		expect(limiter.check("b")).toMatchObject({ allowed: false });
	});

	it("should round retryAfterSeconds up and never report less than one second", () => {
		let now = 1_000;
		const rounding = createInMemoryRateLimiter({ limit: 1, windowMs: 2_000, now: () => now });
		rounding.check("key");
		expect(rounding.check("key").retryAfterSeconds).toBe(2);

		const fractional = createInMemoryRateLimiter({ limit: 1, windowMs: 2_000, now: () => now });
		fractional.check("key");
		now = 1_900;
		expect(fractional.check("key").retryAfterSeconds).toBe(2);

		now = 499;
		const subSecond = createInMemoryRateLimiter({ limit: 1, windowMs: 500, now: () => now });
		subSecond.check("key");
		expect(subSecond.check("key").retryAfterSeconds).toBe(1);
	});

	it("should evict the oldest key when maxKeys is reached", () => {
		const limiter = createInMemoryRateLimiter({
			limit: 1,
			windowMs: 60_000,
			now: () => 0,
			maxKeys: 2,
		});

		expect(limiter.check("a")).toMatchObject({ allowed: true });
		expect(limiter.check("b")).toMatchObject({ allowed: true });
		expect(limiter.check("c")).toMatchObject({ allowed: true });

		expect(limiter.check("b")).toMatchObject({ allowed: false });
		expect(limiter.check("a")).toMatchObject({ allowed: true });
	});

	it("should drop expired buckets before evicting live ones", () => {
		let now = 0;
		const limiter = createInMemoryRateLimiter({
			limit: 1,
			windowMs: 1_000,
			now: () => now,
			maxKeys: 3,
		});

		expect(limiter.check("a")).toMatchObject({ allowed: true });
		now = 500;
		expect(limiter.check("b")).toMatchObject({ allowed: true });
		expect(limiter.check("c")).toMatchObject({ allowed: true });

		now = 1_000;
		expect(limiter.check("d")).toMatchObject({ allowed: true });
		expect(limiter.check("b")).toMatchObject({ allowed: false });
	});

	it("should throw RangeError for invalid options", () => {
		expect(() => createInMemoryRateLimiter({ limit: 0, windowMs: 1_000 })).toThrow(RangeError);
		expect(() => createInMemoryRateLimiter({ limit: 1.5, windowMs: 1_000 })).toThrow(RangeError);
		expect(() => createInMemoryRateLimiter({ limit: 1, windowMs: 0 })).toThrow(RangeError);
		expect(() => createInMemoryRateLimiter({ limit: 1, windowMs: Number.NaN })).toThrow(RangeError);
		expect(() => createInMemoryRateLimiter({ limit: 1, windowMs: 1_000, maxKeys: 0 })).toThrow(
			RangeError,
		);
		expect(() => createInMemoryRateLimiter({ limit: 1, windowMs: 1_000, maxKeys: 1.5 })).toThrow(
			RangeError,
		);
	});
});

describe("clientIpFromHeaders", () => {
	it("should use the first trimmed x-forwarded-for entry", () => {
		const headers = new Headers({
			"x-forwarded-for": " 203.0.113.7 , 10.0.0.1, 10.0.0.2",
			"x-real-ip": "198.51.100.9",
		});

		expect(clientIpFromHeaders(headers)).toBe("203.0.113.7");
	});

	it("should fall back to x-real-ip", () => {
		expect(clientIpFromHeaders(new Headers({ "x-real-ip": " 198.51.100.9 " }))).toBe(
			"198.51.100.9",
		);
	});

	it("should fall back to unknown when no forwarding header is present", () => {
		expect(clientIpFromHeaders(new Headers())).toBe("unknown");
	});

	it("should cap the client key at 64 characters", () => {
		const headers = new Headers({ "x-forwarded-for": "a".repeat(80) });

		expect(clientIpFromHeaders(headers)).toHaveLength(64);
	});
});

describe("rateLimitHeaders", () => {
	it("should format limit, remaining and the epoch-second reset", () => {
		expect(
			rateLimitHeaders({
				allowed: true,
				limit: 20,
				remaining: 7,
				resetAt: 61_500,
				retryAfterSeconds: 0,
			}),
		).toEqual({
			"x-ratelimit-limit": "20",
			"x-ratelimit-remaining": "7",
			"x-ratelimit-reset": "62",
		});
	});
});
