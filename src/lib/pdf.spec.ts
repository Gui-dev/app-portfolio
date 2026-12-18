import serverlessChromium from "@sparticuz/chromium";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	closePdfBrowser,
	createPdfRenderer,
	type PdfRenderer,
	PdfUnavailableError,
	renderPdfResponse,
	renderProfilePdf,
	renderProfilePdfResponse,
	resolveChromiumExecutable,
} from "./pdf";

vi.mock("puppeteer-core", () => ({
	default: {
		launch: vi.fn(),
		defaultArgs: vi.fn(),
	},
}));

vi.mock("@sparticuz/chromium", () => ({
	default: {
		args: ["--no-sandbox", "--headless='shell'"],
		executablePath: vi.fn(),
	},
}));

const url = "http://localhost:3000/bruce-wayne/print";
const RENDER_CEILING_MS = 45_000;

type FakePage = {
	goto: ReturnType<typeof vi.fn>;
	emulateMediaType: ReturnType<typeof vi.fn>;
	pdf: ReturnType<typeof vi.fn>;
	close: ReturnType<typeof vi.fn>;
};

function fakePage(overrides: Partial<FakePage> = {}): FakePage {
	return {
		goto: vi.fn().mockResolvedValue(undefined),
		emulateMediaType: vi.fn().mockResolvedValue(undefined),
		pdf: vi.fn().mockResolvedValue(new Uint8Array(Buffer.from("%PDF-1.4"))),
		close: vi.fn().mockResolvedValue(undefined),
		...overrides,
	};
}

function fakeBrowser(page: FakePage) {
	return {
		connected: true,
		newPage: vi.fn().mockResolvedValue(page),
		close: vi.fn().mockResolvedValue(undefined),
		process: () => null,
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

function asBrowser(browser: ReturnType<typeof fakeBrowser>): Browser {
	return browser as unknown as Browser;
}

async function flushMicrotasks(): Promise<void> {
	for (let index = 0; index < 6; index += 1) {
		await Promise.resolve();
	}
}

describe("resolveChromiumExecutable", () => {
	it("should prefer the configured browser path", () => {
		expect(resolveChromiumExecutable({ configured: "/custom/chrome", exists: () => true })).toBe(
			"/custom/chrome",
		);
	});

	it("should fall back to a system chromium when none is configured", () => {
		const exists = (path: string) => path === "/usr/bin/chromium";

		expect(resolveChromiumExecutable({ configured: "", exists })).toBe("/usr/bin/chromium");
	});

	it("should return undefined when no browser exists", () => {
		expect(resolveChromiumExecutable({ configured: "", exists: () => false })).toBeUndefined();
	});
});

describe("pdf", () => {
	beforeEach(() => {
		vi.mocked(puppeteer.launch).mockReset();
		vi.mocked(puppeteer.defaultArgs).mockReset().mockResolvedValue(["--default-arg"]);
		vi.mocked(serverlessChromium.executablePath).mockReset().mockResolvedValue("/tmp/chromium");
	});

	afterEach(async () => {
		vi.useRealTimers();
		vi.unstubAllEnvs();
		await closePdfBrowser();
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

	it("should launch the local system chromium outside Vercel", async () => {
		vi.stubEnv("VERCEL", "");
		vi.stubEnv("PLAYWRIGHT_CHROMIUM_PATH", "/usr/bin/chromium");
		const page = fakePage();
		const browser = fakeBrowser(page);
		vi.mocked(puppeteer.launch).mockResolvedValue(asBrowser(browser));

		await createPdfRenderer().render(url);

		expect(serverlessChromium.executablePath).not.toHaveBeenCalled();
		expect(puppeteer.launch).toHaveBeenCalledWith({
			executablePath: "/usr/bin/chromium",
			args: ["--no-sandbox"],
			headless: true,
		});
		expect(page.goto).toHaveBeenCalledWith(url, {
			waitUntil: "networkidle0",
			timeout: 30_000,
		});
		expect(page.emulateMediaType).toHaveBeenCalledWith("print");
		expect(page.pdf).toHaveBeenCalledWith({
			format: "A4",
			printBackground: true,
			preferCSSPageSize: true,
		});
	});

	it("should launch the serverless chromium when VERCEL is set", async () => {
		vi.stubEnv("VERCEL", "1");
		const page = fakePage();
		const browser = fakeBrowser(page);
		vi.mocked(puppeteer.launch).mockResolvedValue(asBrowser(browser));

		await createPdfRenderer().render(url);

		expect(serverlessChromium.executablePath).toHaveBeenCalled();
		expect(puppeteer.defaultArgs).toHaveBeenCalledWith({
			args: serverlessChromium.args,
			headless: "shell",
		});
		expect(puppeteer.launch).toHaveBeenCalledWith({
			executablePath: "/tmp/chromium",
			args: ["--default-arg"],
			headless: "shell",
		});
	});

	it("should reuse a single browser across renders", async () => {
		const page = fakePage();
		const browser = fakeBrowser(page);
		vi.mocked(puppeteer.launch).mockResolvedValue(asBrowser(browser));
		const renderer = createPdfRenderer();

		await renderer.render(url);
		await renderer.render(url);

		expect(puppeteer.launch).toHaveBeenCalledTimes(1);
		expect(browser.newPage).toHaveBeenCalledTimes(2);
	});

	it("should close cleanly and stay idempotent when no browser exists", async () => {
		await expect(closePdfBrowser()).resolves.toBeUndefined();
		await expect(closePdfBrowser()).resolves.toBeUndefined();
	});

	it("should close a browser that finishes launching after closePdfBrowser", async () => {
		let resolveLaunch: ((browser: Browser) => void) | undefined;
		vi.mocked(puppeteer.launch).mockImplementation(
			() =>
				new Promise<Browser>((resolve) => {
					resolveLaunch = resolve;
				}),
		);
		const kill = vi.fn(() => true);
		const close = vi.fn().mockResolvedValue(undefined);
		const browser = { close, process: () => ({ kill }) } as unknown as Browser;

		const render = createPdfRenderer().render(url);
		await flushMicrotasks();
		expect(resolveLaunch).toBeTypeOf("function");

		const closing = closePdfBrowser();
		resolveLaunch?.(browser);

		await expect(render).rejects.toBeInstanceOf(PdfUnavailableError);
		await closing;
		expect(kill).toHaveBeenCalledWith("SIGKILL");
		expect(close).toHaveBeenCalledTimes(1);
	});

	it("should reject and close the page when navigation stalls past the render ceiling", async () => {
		vi.useFakeTimers();
		const page = fakePage({ goto: vi.fn(() => new Promise(() => {})) });
		const browser = fakeBrowser(page);
		vi.mocked(puppeteer.launch).mockResolvedValue(asBrowser(browser));

		const render = createPdfRenderer().render(url);
		const rejection = expect(render).rejects.toMatchObject({
			name: "PdfUnavailableError",
			message: "PDF render timed out",
		});
		await flushMicrotasks();
		await vi.advanceTimersByTimeAsync(RENDER_CEILING_MS);

		await rejection;
		expect(page.close).toHaveBeenCalled();
	});

	it("should reject and close the page when pdf generation stalls past the render ceiling", async () => {
		vi.useFakeTimers();
		const page = fakePage({ pdf: vi.fn(() => new Promise(() => {})) });
		const browser = fakeBrowser(page);
		vi.mocked(puppeteer.launch).mockResolvedValue(asBrowser(browser));

		const render = createPdfRenderer().render(url);
		const rejection = expect(render).rejects.toMatchObject({
			name: "PdfUnavailableError",
			message: "PDF render timed out",
		});
		await flushMicrotasks();
		await vi.advanceTimersByTimeAsync(RENDER_CEILING_MS);

		await rejection;
		expect(page.close).toHaveBeenCalled();
	});

	it("should reject and close the page when media emulation stalls past the render ceiling", async () => {
		vi.useFakeTimers();
		const page = fakePage({ emulateMediaType: vi.fn(() => new Promise(() => {})) });
		const browser = fakeBrowser(page);
		vi.mocked(puppeteer.launch).mockResolvedValue(asBrowser(browser));

		const render = createPdfRenderer().render(url);
		const rejection = expect(render).rejects.toMatchObject({
			name: "PdfUnavailableError",
			message: "PDF render timed out",
		});
		await flushMicrotasks();
		await vi.advanceTimersByTimeAsync(RENDER_CEILING_MS);

		await rejection;
		expect(page.close).toHaveBeenCalled();
	});

	it("should clear the render timer after a successful render", async () => {
		vi.useFakeTimers();
		const page = fakePage();
		const browser = fakeBrowser(page);
		vi.mocked(puppeteer.launch).mockResolvedValue(asBrowser(browser));

		const render = createPdfRenderer().render(url);
		await flushMicrotasks();
		await expect(render).resolves.toBeInstanceOf(Uint8Array);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("should close a page that resolves after the render ceiling expired", async () => {
		vi.useFakeTimers();
		let resolveNewPage: ((page: Page) => void) | undefined;
		const browser = {
			connected: true,
			newPage: vi.fn(
				() =>
					new Promise<Page>((resolve) => {
						resolveNewPage = resolve;
					}),
			),
			close: vi.fn().mockResolvedValue(undefined),
			process: () => null,
		};
		vi.mocked(puppeteer.launch).mockResolvedValue(browser as unknown as Browser);

		const render = createPdfRenderer().render(url);
		const rejection = expect(render).rejects.toMatchObject({
			name: "PdfUnavailableError",
			message: "PDF render timed out",
		});
		await flushMicrotasks();
		await vi.advanceTimersByTimeAsync(RENDER_CEILING_MS);
		await rejection;

		const page = fakePage();
		resolveNewPage?.(page as unknown as Page);
		await vi.advanceTimersByTimeAsync(0);

		expect(page.close).toHaveBeenCalledTimes(1);
	});

	it("should not let a stale launch clear the current launch promise", async () => {
		const launches: Array<{
			resolve: (browser: Browser) => void;
			reject: (error: Error) => void;
		}> = [];
		vi.mocked(puppeteer.launch).mockImplementation(
			() =>
				new Promise<Browser>((resolve, reject) => {
					launches.push({ resolve, reject });
				}),
		);
		const page = fakePage();
		const browser = fakeBrowser(page);

		await closePdfBrowser();
		const renderer = createPdfRenderer();

		const renderA = renderer.render(url);
		await flushMicrotasks();
		expect(launches).toHaveLength(1);
		void closePdfBrowser();
		const renderB = renderer.render(url);
		await flushMicrotasks();
		expect(launches).toHaveLength(2);

		launches[0].reject(new Error("stale launch failed"));
		await expect(renderA).rejects.toBeInstanceOf(PdfUnavailableError);

		const renderC = renderer.render(url);
		await flushMicrotasks();
		expect(puppeteer.launch).toHaveBeenCalledTimes(2);

		launches[1].resolve(asBrowser(browser));
		await expect(renderB).resolves.toBeInstanceOf(Uint8Array);
		await expect(renderC).resolves.toBeInstanceOf(Uint8Array);

		for (const launch of launches) launch.resolve(asBrowser(browser));
		await Promise.allSettled([renderB, renderC]);
	});
});
