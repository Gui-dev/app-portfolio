import { describe, expect, it, vi } from "vitest";
import { type PdfRenderer, PdfUnavailableError } from "./pdf";
import { createPdfRouteHandler } from "./pdf-route";
import { createInMemoryRateLimiter, type RateLimiter } from "./rate-limit";

const bytes = new Uint8Array([37, 80, 68, 70, 45]);

function permissiveLimiter(): RateLimiter {
	return createInMemoryRateLimiter({ limit: 1_000, windowMs: 60_000 });
}

function fakeLookup(profile: { slug: string | null } | null) {
	return vi.fn().mockResolvedValue(profile);
}

function fakeRenderer(result: Uint8Array | Error): PdfRenderer {
	return {
		render:
			result instanceof Error
				? vi.fn().mockRejectedValue(result)
				: vi.fn().mockResolvedValue(result),
	};
}

function call(
	getProfileBySlug: ReturnType<typeof fakeLookup>,
	renderer: PdfRenderer,
	appUrl: string,
	rawSlug: string,
	options: { rateLimiter?: RateLimiter; headers?: HeadersInit } = {},
): Promise<Response> {
	const GET = createPdfRouteHandler({
		getProfileBySlug,
		appUrl,
		renderer,
		rateLimiter: options.rateLimiter ?? permissiveLimiter(),
	});
	return GET(new Request("http://localhost:3000/api/pdf", { headers: options.headers }), {
		params: Promise.resolve({ slug: rawSlug }),
	});
}

describe("pdf-route", () => {
	it("should return 404 without a lookup when the slug normalizes to empty", async () => {
		const getProfileBySlug = fakeLookup(null);
		const renderer = fakeRenderer(bytes);

		const response = await call(getProfileBySlug, renderer, "http://localhost:3000", "!!!");

		expect(response.status).toBe(404);
		await expect(response.text()).resolves.toBe("");
		expect(response.headers.get("x-ratelimit-limit")).toBe("1000");
		expect(response.headers.get("x-ratelimit-remaining")).toBe("999");
		expect(response.headers.get("x-ratelimit-reset")).not.toBeNull();
		expect(getProfileBySlug).not.toHaveBeenCalled();
		expect(renderer.render).not.toHaveBeenCalled();
	});

	it("should return 404 without rendering when the profile is missing", async () => {
		const getProfileBySlug = fakeLookup(null);
		const renderer = fakeRenderer(bytes);

		const response = await call(getProfileBySlug, renderer, "http://localhost:3000", "bruce-wayne");

		expect(response.status).toBe(404);
		expect(getProfileBySlug).toHaveBeenCalledWith("bruce-wayne");
		expect(renderer.render).not.toHaveBeenCalled();
	});

	it("should return the rendered pdf with the expected headers", async () => {
		const getProfileBySlug = fakeLookup({ slug: "bruce-wayne" });
		const renderer = fakeRenderer(bytes);

		const response = await call(getProfileBySlug, renderer, "http://localhost:3000", "bruce-wayne");

		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toBe("application/pdf");
		expect(response.headers.get("content-disposition")).toContain(
			'attachment; filename="bruce-wayne.pdf"',
		);
		expect(response.headers.get("cache-control")).toBe("no-store");
		expect(response.headers.get("x-robots-tag")).toBe("noindex");
		expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
		expect(renderer.render).toHaveBeenCalledWith("http://localhost:3000/bruce-wayne/print");
	});

	it("should trim trailing slashes from the app url", async () => {
		const getProfileBySlug = fakeLookup({ slug: "bruce-wayne" });
		const renderer = fakeRenderer(bytes);

		const response = await call(
			getProfileBySlug,
			renderer,
			"http://localhost:3000///",
			"bruce-wayne",
		);

		expect(response.status).toBe(200);
		expect(renderer.render).toHaveBeenCalledWith("http://localhost:3000/bruce-wayne/print");
	});

	it("should fall back to the requested slug when the profile slug is null", async () => {
		const getProfileBySlug = fakeLookup({ slug: null });
		const renderer = fakeRenderer(bytes);

		const response = await call(getProfileBySlug, renderer, "http://localhost:3000", "Bruce Wayne");

		expect(getProfileBySlug).toHaveBeenCalledWith("bruce-wayne");
		expect(response.status).toBe(200);
		expect(response.headers.get("content-disposition")).toContain(
			'attachment; filename="bruce-wayne.pdf"',
		);
		expect(renderer.render).toHaveBeenCalledWith("http://localhost:3000/bruce-wayne/print");
	});

	it("should return 503 when the renderer reports the pdf is unavailable", async () => {
		const getProfileBySlug = fakeLookup({ slug: "bruce-wayne" });
		const renderer = fakeRenderer(new PdfUnavailableError("no browser"));

		const response = await call(getProfileBySlug, renderer, "http://localhost:3000", "bruce-wayne");

		expect(response.status).toBe(503);
		expect(response.headers.get("cache-control")).toBe("no-store");
		expect(response.headers.get("x-ratelimit-limit")).toBe("1000");
		await expect(response.json()).resolves.toEqual({ error: "PDF_UNAVAILABLE" });
	});

	it("should map a generic renderer error to 503", async () => {
		const getProfileBySlug = fakeLookup({ slug: "bruce-wayne" });
		const renderer = fakeRenderer(new Error("boom"));

		const response = await call(getProfileBySlug, renderer, "http://localhost:3000", "bruce-wayne");

		expect(response.status).toBe(503);
		expect(response.headers.get("cache-control")).toBe("no-store");
		await expect(response.json()).resolves.toEqual({ error: "PDF_UNAVAILABLE" });
	});

	it("should return 429 with retry and rate-limit headers without lookup or render when denied", async () => {
		const getProfileBySlug = fakeLookup({ slug: "bruce-wayne" });
		const renderer = fakeRenderer(bytes);
		const rateLimiter: RateLimiter = {
			check: vi.fn().mockReturnValue({
				allowed: false,
				limit: 20,
				remaining: 0,
				resetAt: 61_000,
				retryAfterSeconds: 42,
			}),
		};

		const response = await call(
			getProfileBySlug,
			renderer,
			"http://localhost:3000",
			"bruce-wayne",
			{
				rateLimiter,
			},
		);

		expect(response.status).toBe(429);
		expect(response.headers.get("cache-control")).toBe("no-store");
		expect(response.headers.get("retry-after")).toBe("42");
		expect(response.headers.get("x-ratelimit-limit")).toBe("20");
		expect(response.headers.get("x-ratelimit-remaining")).toBe("0");
		expect(response.headers.get("x-ratelimit-reset")).toBe("61");
		await expect(response.json()).resolves.toEqual({ error: "RATE_LIMITED" });
		expect(getProfileBySlug).not.toHaveBeenCalled();
		expect(renderer.render).not.toHaveBeenCalled();
	});

	it("should advertise the rate-limit budget on an admitted response", async () => {
		const getProfileBySlug = fakeLookup({ slug: "bruce-wayne" });
		const renderer = fakeRenderer(bytes);

		const response = await call(getProfileBySlug, renderer, "http://localhost:3000", "bruce-wayne");

		expect(response.status).toBe(200);
		expect(response.headers.get("x-ratelimit-limit")).toBe("1000");
		expect(response.headers.get("x-ratelimit-remaining")).toBe("999");
		expect(response.headers.get("x-ratelimit-reset")).not.toBeNull();
	});

	it("should key the limiter on the first x-forwarded-for entry", async () => {
		const getProfileBySlug = fakeLookup({ slug: "bruce-wayne" });
		const renderer = fakeRenderer(bytes);
		const check = vi.fn().mockReturnValue({
			allowed: true,
			limit: 20,
			remaining: 19,
			resetAt: 61_000,
			retryAfterSeconds: 0,
		});
		const rateLimiter: RateLimiter = { check };

		await call(getProfileBySlug, renderer, "http://localhost:3000", "bruce-wayne", {
			rateLimiter,
			headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" },
		});

		expect(check).toHaveBeenCalledWith("203.0.113.7");
	});
});
