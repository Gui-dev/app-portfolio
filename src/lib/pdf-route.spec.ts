import { describe, expect, it, vi } from "vitest";
import { type PdfRenderer, PdfUnavailableError } from "./pdf";
import { createPdfRouteHandler } from "./pdf-route";

const bytes = new Uint8Array([37, 80, 68, 70, 45]);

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
): Promise<Response> {
	const GET = createPdfRouteHandler({ getProfileBySlug, appUrl, renderer });
	return GET(new Request("http://localhost:3000/api/pdf"), {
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
});
