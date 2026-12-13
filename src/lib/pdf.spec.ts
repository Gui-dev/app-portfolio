import { type Browser, chromium } from "playwright";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	closePdfBrowser,
	createPlaywrightRenderer,
	type PdfRenderer,
	PdfUnavailableError,
	renderPdfResponse,
	renderProfilePdf,
	renderProfilePdfResponse,
	resolveChromiumExecutable,
} from "./pdf";

vi.mock("playwright", () => ({
	chromium: { launch: vi.fn() },
}));

const url = "http://localhost:3000/bruce-wayne/print";
const RENDER_CEILING_MS = 45_000;

type FakePage = {
	goto: ReturnType<typeof vi.fn>;
	emulateMedia: ReturnType<typeof vi.fn>;
	pdf: ReturnType<typeof vi.fn>;
	close: ReturnType<typeof vi.fn>;
};

function fakePage(overrides: Partial<FakePage> = {}): FakePage {
	return {
		goto: vi.fn().mockResolvedValue(undefined),
		emulateMedia: vi.fn().mockResolvedValue(undefined),
		pdf: vi.fn().mockResolvedValue(Buffer.from("%PDF-1.4")),
		close: vi.fn().mockResolvedValue(undefined),
		...overrides,
	};
}

function fakeBrowser(page: FakePage) {
	return {
		isConnected: () => true,
		newPage: vi.fn().mockResolvedValue(page),
		close: vi.fn().mockResolvedValue(undefined),
	};
}

function fakeRenderer(result: Uint8Array | Error): PdfRenderer {
	return {
		render:
			result instanceof Error
				? vi.fn().mockRejectedValue(result)
				: vi.fn().mockResolvedValue(result),
	};
}

describe("resolveChromiumExecutable", () => {
	it("should prefer the configured playwright browser path", () => {
		expect(resolveChromiumExecutable({ configured: "/custom/chrome", exists: () => true })).toBe(
			"/custom/chrome",
		);
	});

	it("should fall back to a system chromium when none is configured", () => {
		const exists = (path: string) => path === "/usr/bin/chromium";

		expect(resolveChromiumExecutable({ configured: "", exists })).toBe("/usr/bin/chromium");
	});

	it("should let playwright resolve its bundled browser when nothing exists", () => {
		expect(resolveChromiumExecutable({ configured: "", exists: () => false })).toBeUndefined();
	});
});

describe("pdf", () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.mocked(chromium.launch).mockReset();
	});

	it("should return the bytes produced by the renderer", async () => {
		const bytes = new Uint8Array([37, 80, 68, 70, 45]);
		const renderer = fakeRenderer(bytes);

		await expect(renderProfilePdf(renderer, url)).resolves.toBe(bytes);
		expect(renderer.render).toHaveBeenCalledWith(url);
	});

	it("should reject with PdfUnavailableError when the renderer fails", async () => {
		await expect(
			renderProfilePdf(fakeRenderer(new Error("chromium crashed")), url),
		).rejects.toBeInstanceOf(PdfUnavailableError);
	});

	it("should preserve an existing PdfUnavailableError", async () => {
		const unavailable = new PdfUnavailableError("no browser");
		await expect(renderProfilePdf(fakeRenderer(unavailable), url)).rejects.toBe(unavailable);
	});

	it("should set the pdf headers", async () => {
		const bytes = new Uint8Array([37, 80, 68, 70, 45]);
		const response = renderPdfResponse(bytes, "bruce-wayne");

		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toBe("application/pdf");
		expect(response.headers.get("content-disposition")).toContain(
			'attachment; filename="bruce-wayne.pdf"',
		);
		expect(response.headers.get("cache-control")).toBe("no-store");
		expect(response.headers.get("x-robots-tag")).toBe("noindex");
		expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
	});

	it("should return 503 when chromium is unavailable", async () => {
		const response = await renderProfilePdfResponse(
			fakeRenderer(new Error("chromium crashed")),
			url,
			"bruce-wayne",
		);

		expect(response.status).toBe(503);
		expect(response.headers.get("cache-control")).toBe("no-store");
		expect(await response.json()).toEqual({ error: "PDF_UNAVAILABLE" });
	});

	it("should return the pdf response on success", async () => {
		const bytes = new Uint8Array([37, 80, 68, 70, 45]);
		const response = await renderProfilePdfResponse(fakeRenderer(bytes), url, "bruce-wayne");

		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toBe("application/pdf");
		expect(response.headers.get("content-disposition")).toContain(
			'attachment; filename="bruce-wayne.pdf"',
		);
		expect(response.headers.get("cache-control")).toBe("no-store");
		expect(response.headers.get("x-robots-tag")).toBe("noindex");
		expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
	});

	it("should reuse a single browser across renders", async () => {
		const page = {
			goto: vi.fn().mockResolvedValue(undefined),
			emulateMedia: vi.fn().mockResolvedValue(undefined),
			pdf: vi.fn().mockResolvedValue(Buffer.from("%PDF-1.4")),
			close: vi.fn().mockResolvedValue(undefined),
		};
		const browser = {
			isConnected: () => true,
			newPage: vi.fn().mockResolvedValue(page),
			close: vi.fn().mockResolvedValue(undefined),
		};
		vi.mocked(chromium.launch).mockResolvedValue(browser as unknown as Browser);

		try {
			const renderer = createPlaywrightRenderer();
			await renderer.render(url);
			await renderer.render(url);

			expect(chromium.launch).toHaveBeenCalledTimes(1);
			expect(browser.newPage).toHaveBeenCalledTimes(2);
		} finally {
			await closePdfBrowser();
		}
	});

	it("should close cleanly and stay idempotent when no browser exists", async () => {
		await expect(closePdfBrowser()).resolves.toBeUndefined();
		await expect(closePdfBrowser()).resolves.toBeUndefined();
	});

	it("should close a browser that finishes launching after closePdfBrowser", async () => {
		let resolveLaunch: ((browser: Browser) => void) | undefined;
		vi.mocked(chromium.launch).mockImplementation(
			() =>
				new Promise<Browser>((resolve) => {
					resolveLaunch = resolve;
				}),
		);
		const kill = vi.fn(() => true);
		const close = vi.fn().mockResolvedValue(undefined);
		const browser = { close, process: () => ({ kill }) } as unknown as Browser;

		try {
			const render = createPlaywrightRenderer().render(url);
			expect(resolveLaunch).toBeTypeOf("function");

			const closing = closePdfBrowser();
			resolveLaunch?.(browser);

			await expect(render).rejects.toBeInstanceOf(PdfUnavailableError);
			await closing;
			expect(kill).toHaveBeenCalledWith("SIGKILL");
			expect(close).toHaveBeenCalledTimes(1);
		} finally {
			await closePdfBrowser();
		}
	});

	it("should reject and close the page when navigation stalls past the render ceiling", async () => {
		vi.useFakeTimers();
		const page = fakePage({ goto: vi.fn(() => new Promise(() => {})) });
		const browser = fakeBrowser(page);
		vi.mocked(chromium.launch).mockResolvedValue(browser as unknown as Browser);

		try {
			const render = createPlaywrightRenderer().render(url);
			const rejection = expect(render).rejects.toMatchObject({
				name: "PdfUnavailableError",
				message: "PDF render timed out",
			});
			await vi.advanceTimersByTimeAsync(0);
			await vi.advanceTimersByTimeAsync(RENDER_CEILING_MS);

			await rejection;
			expect(page.close).toHaveBeenCalled();
		} finally {
			vi.useRealTimers();
			await closePdfBrowser();
		}
	});

	it("should reject and close the page when pdf generation stalls past the render ceiling", async () => {
		vi.useFakeTimers();
		const page = fakePage({ pdf: vi.fn(() => new Promise(() => {})) });
		const browser = fakeBrowser(page);
		vi.mocked(chromium.launch).mockResolvedValue(browser as unknown as Browser);

		try {
			const render = createPlaywrightRenderer().render(url);
			const rejection = expect(render).rejects.toMatchObject({
				name: "PdfUnavailableError",
				message: "PDF render timed out",
			});
			await vi.advanceTimersByTimeAsync(0);
			await vi.advanceTimersByTimeAsync(RENDER_CEILING_MS);

			await rejection;
			expect(page.close).toHaveBeenCalled();
		} finally {
			vi.useRealTimers();
			await closePdfBrowser();
		}
	});

	it("should reject and close the page when media emulation stalls past the render ceiling", async () => {
		vi.useFakeTimers();
		const page = fakePage({ emulateMedia: vi.fn(() => new Promise(() => {})) });
		const browser = fakeBrowser(page);
		vi.mocked(chromium.launch).mockResolvedValue(browser as unknown as Browser);

		try {
			const render = createPlaywrightRenderer().render(url);
			const rejection = expect(render).rejects.toMatchObject({
				name: "PdfUnavailableError",
				message: "PDF render timed out",
			});
			await vi.advanceTimersByTimeAsync(0);
			await vi.advanceTimersByTimeAsync(RENDER_CEILING_MS);

			await rejection;
			expect(page.close).toHaveBeenCalled();
		} finally {
			vi.useRealTimers();
			await closePdfBrowser();
		}
	});

	it("should clear the render timer after a successful render", async () => {
		vi.useFakeTimers();
		const page = fakePage();
		const browser = fakeBrowser(page);
		vi.mocked(chromium.launch).mockResolvedValue(browser as unknown as Browser);

		try {
			const render = createPlaywrightRenderer().render(url);
			await expect(render).resolves.toBeInstanceOf(Uint8Array);
			expect(vi.getTimerCount()).toBe(0);
		} finally {
			vi.useRealTimers();
			await closePdfBrowser();
		}
	});

	it("should close a page that resolves after the render ceiling expired", async () => {
		vi.useFakeTimers();
		let resolveNewPage: ((page: FakePage) => void) | undefined;
		const browser = {
			isConnected: () => true,
			newPage: vi.fn(
				() =>
					new Promise<FakePage>((resolve) => {
						resolveNewPage = resolve;
					}),
			),
			close: vi.fn().mockResolvedValue(undefined),
		};
		vi.mocked(chromium.launch).mockResolvedValue(browser as unknown as Browser);

		try {
			const render = createPlaywrightRenderer().render(url);
			const rejection = expect(render).rejects.toMatchObject({
				name: "PdfUnavailableError",
				message: "PDF render timed out",
			});
			await vi.advanceTimersByTimeAsync(0);
			await vi.advanceTimersByTimeAsync(RENDER_CEILING_MS);
			await rejection;

			const page = fakePage();
			resolveNewPage?.(page);
			await vi.advanceTimersByTimeAsync(0);

			expect(page.close).toHaveBeenCalledTimes(1);
		} finally {
			vi.useRealTimers();
			await closePdfBrowser();
		}
	});

	it("should not let a stale launch clear the current launch promise", async () => {
		const launches: Array<{
			resolve: (browser: Browser) => void;
			reject: (error: Error) => void;
		}> = [];
		vi.mocked(chromium.launch).mockImplementation(
			() =>
				new Promise<Browser>((resolve, reject) => {
					launches.push({ resolve, reject });
				}),
		);
		const page = fakePage();
		const browser = fakeBrowser(page);
		let renderB: Promise<Uint8Array> | undefined;
		let renderC: Promise<Uint8Array> | undefined;

		try {
			await closePdfBrowser();
			const renderer = createPlaywrightRenderer();

			const renderA = renderer.render(url);
			expect(launches).toHaveLength(1);
			void closePdfBrowser();
			renderB = renderer.render(url);
			expect(launches).toHaveLength(2);

			launches[0].reject(new Error("stale launch failed"));
			await expect(renderA).rejects.toBeInstanceOf(PdfUnavailableError);

			renderC = renderer.render(url);
			expect(chromium.launch).toHaveBeenCalledTimes(2);

			launches[1].resolve(browser as unknown as Browser);
			await expect(renderB).resolves.toBeInstanceOf(Uint8Array);
			await expect(renderC).resolves.toBeInstanceOf(Uint8Array);
		} finally {
			for (const launch of launches) launch.resolve(browser as unknown as Browser);
			await Promise.allSettled([renderB, renderC]);
			await closePdfBrowser();
		}
	});
});
