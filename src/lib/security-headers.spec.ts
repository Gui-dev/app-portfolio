import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import {
	buildContentSecurityPolicy,
	buildSecurityHeaderRules,
	buildSecurityHeaders,
} from "./security-headers";

function toHeaderMap(headers: Array<{ key: string; value: string }>): Map<string, string> {
	return new Map(headers.map((header) => [header.key, header.value]));
}

describe("content security policy", () => {
	it("should list every directive in the documented order in production", () => {
		const csp = buildContentSecurityPolicy({ production: true });

		expect(csp.split("; ")).toEqual([
			"default-src 'self'",
			"base-uri 'self'",
			"form-action 'self'",
			"frame-ancestors 'none'",
			"object-src 'none'",
			"script-src 'self' 'unsafe-inline'",
			"style-src 'self' 'unsafe-inline'",
			"img-src 'self' data: blob:",
			"font-src 'self' data:",
			"connect-src 'self'",
			"manifest-src 'self'",
			"media-src 'self'",
			"worker-src 'self' blob:",
			"upgrade-insecure-requests",
		]);
		expect(csp).not.toContain("'unsafe-eval'");
	});

	it("should relax the development policy without upgrade-insecure-requests", () => {
		const csp = buildContentSecurityPolicy({ production: false });

		expect(csp).toContain("script-src 'self' 'unsafe-inline' 'unsafe-eval'");
		expect(csp).toContain("connect-src 'self' ws: wss:");
		expect(csp).not.toContain("upgrade-insecure-requests");
	});
});

describe("security headers", () => {
	it("should return the standard headers for production", () => {
		const headers = toHeaderMap(buildSecurityHeaders({ production: true }));

		expect(headers.get("content-security-policy")).toBe(
			buildContentSecurityPolicy({ production: true }),
		);
		expect(headers.get("x-content-type-options")).toBe("nosniff");
		expect(headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
		expect(headers.get("x-frame-options")).toBe("DENY");
		expect(headers.get("permissions-policy")).toBe(
			"camera=(), microphone=(), geolocation=(), payment=(), usb=()",
		);
		expect(headers.get("cross-origin-opener-policy")).toBe("same-origin");
		expect(headers.get("cross-origin-resource-policy")).toBe("same-origin");
	});

	it("should send HSTS only in production", () => {
		expect(
			toHeaderMap(buildSecurityHeaders({ production: true })).get("strict-transport-security"),
		).toBe("max-age=31536000; includeSubDomains");
		expect(buildSecurityHeaders({ production: false })).not.toContainEqual(
			expect.objectContaining({ key: "strict-transport-security" }),
		);
	});

	it("should expose a single catch-all rule without duplicate header keys", () => {
		const rules = buildSecurityHeaderRules({ production: true });

		expect(rules).toHaveLength(1);
		expect(rules[0]?.source).toBe("/(.*)");
		expect(rules[0]?.headers).toEqual(buildSecurityHeaders({ production: true }));

		const keys = rules[0]?.headers.map((header) => header.key) ?? [];
		expect(new Set(keys).size).toBe(keys.length);
	});
});

describe("next config wiring", () => {
	it("should disable the powered-by header and serve the security rule", async () => {
		expect(nextConfig.poweredByHeader).toBe(false);
		expect(nextConfig.serverExternalPackages).toEqual(["puppeteer-core", "@sparticuz/chromium"]);
		expect(nextConfig.outputFileTracingIncludes).toEqual({
			"/api/pdf/**": [
				"./node_modules/.pnpm/@sparticuz+chromium@*/node_modules/@sparticuz/chromium/bin/**",
			],
		});

		const rules = await nextConfig.headers?.();

		// Vitest runs with NODE_ENV=test, so the config takes its non-production
		// branch; the production branch itself is covered above.
		expect(rules).toEqual(buildSecurityHeaderRules({ production: false }));
		expect(rules?.[0]?.source).toBe("/(.*)");
		expect(rules?.[0]?.headers).toContainEqual(
			expect.objectContaining({
				key: "content-security-policy",
				value: expect.stringContaining("'unsafe-eval'"),
			}),
		);
	});
});
