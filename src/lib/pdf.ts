import { existsSync } from "node:fs";
import serverlessChromium from "@sparticuz/chromium";
import puppeteer, { type Browser, type LaunchOptions, type Page } from "puppeteer-core";

export interface PdfRenderer {
	render(url: string): Promise<Uint8Array>;
}

export class PdfUnavailableError extends Error {
	constructor(message = "PDF rendering is unavailable") {
		super(message);
		this.name = "PdfUnavailableError";
	}
}

interface PdfGlobalState {
	__foliocraftPdfBrowser?: Browser | null;
	__foliocraftPdfBrowserPromise?: Promise<Browser> | null;
	__foliocraftPdfLaunchGeneration?: number;
	__foliocraftPdfShutdownHooks?: boolean;
}

const pdfGlobal = globalThis as typeof globalThis & PdfGlobalState;

const SYSTEM_CHROMIUM_CANDIDATES = [
	"/usr/bin/chromium",
	"/usr/bin/chromium-browser",
	"/usr/bin/google-chrome",
	"/usr/bin/google-chrome-stable",
] as const;

/**
 * Resolves the browser binary for local/container PDF rendering. Prefers the
 * configured path (`PLAYWRIGHT_CHROMIUM_PATH`, set by the Dockerfile and
 * compose), then a system Chromium. Returns undefined when no candidate is
 * found; `puppeteer-core` has no bundled browser, so the launch then fails and
 * the route responds 503.
 */
export function resolveChromiumExecutable({
	configured = process.env.PLAYWRIGHT_CHROMIUM_PATH,
	exists = existsSync,
}: {
	configured?: string;
	exists?: (path: string) => boolean;
} = {}): string | undefined {
	const trimmed = configured?.trim();
	if (trimmed) return trimmed;
	return SYSTEM_CHROMIUM_CANDIDATES.find((candidate) => exists(candidate));
}

const PDF_NAVIGATION_TIMEOUT_MS = 30_000;
const PDF_RENDER_TIMEOUT_MS = 45_000;

/**
 * Vercel functions have no system browser, so they use the Chromium binary
 * unpacked by `@sparticuz/chromium` together with its serverless flags.
 * Everywhere else the container/local system Chromium is used.
 */
async function resolveLaunchOptions(): Promise<LaunchOptions> {
	if (process.env.VERCEL) {
		const [executablePath, args] = await Promise.all([
			serverlessChromium.executablePath(),
			puppeteer.defaultArgs({ args: serverlessChromium.args, headless: "shell" }),
		]);
		return { executablePath, args, headless: "shell" };
	}

	return {
		executablePath: resolveChromiumExecutable(),
		args: ["--no-sandbox"],
		headless: true,
	};
}

function killBrowserProcess(browser: Browser | null | undefined): void {
	const child = browser?.process?.();
	if (child && !child.killed) {
		try {
			child.kill("SIGKILL");
		} catch {
			// The browser may already have exited.
		}
	}
}

async function getBrowser(): Promise<Browser> {
	const current = pdfGlobal.__foliocraftPdfBrowser;
	if (current?.connected) return current;

	if (!pdfGlobal.__foliocraftPdfBrowserPromise) {
		pdfGlobal.__foliocraftPdfBrowser = null;
		const generation = (pdfGlobal.__foliocraftPdfLaunchGeneration ?? 0) + 1;
		pdfGlobal.__foliocraftPdfLaunchGeneration = generation;
		pdfGlobal.__foliocraftPdfBrowserPromise = resolveLaunchOptions()
			.then((options) => puppeteer.launch(options))
			.then(async (browser) => {
				if (pdfGlobal.__foliocraftPdfLaunchGeneration !== generation) {
					killBrowserProcess(browser);
					await browser.close().catch(() => {});
					throw new PdfUnavailableError("PDF browser was closed during launch");
				}
				pdfGlobal.__foliocraftPdfBrowser = browser;
				pdfGlobal.__foliocraftPdfBrowserPromise = null;
				return browser;
			})
			.catch((error: unknown) => {
				if (pdfGlobal.__foliocraftPdfLaunchGeneration === generation) {
					pdfGlobal.__foliocraftPdfBrowserPromise = null;
				}
				throw error;
			});
	}

	return pdfGlobal.__foliocraftPdfBrowserPromise;
}

export async function closePdfBrowser(): Promise<void> {
	pdfGlobal.__foliocraftPdfLaunchGeneration = (pdfGlobal.__foliocraftPdfLaunchGeneration ?? 0) + 1;
	const browser = pdfGlobal.__foliocraftPdfBrowser;
	const pending = pdfGlobal.__foliocraftPdfBrowserPromise;
	pdfGlobal.__foliocraftPdfBrowser = null;
	pdfGlobal.__foliocraftPdfBrowserPromise = null;

	killBrowserProcess(browser);
	await browser?.close().catch(() => {});
	if (pending) await pending.catch(() => {});
}

if (!pdfGlobal.__foliocraftPdfShutdownHooks) {
	pdfGlobal.__foliocraftPdfShutdownHooks = true;
	const closeOnExit = () => {
		// Next's own signal handler can call process.exit before async cleanup runs.
		killBrowserProcess(pdfGlobal.__foliocraftPdfBrowser);
		void closePdfBrowser();
	};
	process.prependOnceListener("SIGTERM", closeOnExit);
	process.prependOnceListener("SIGINT", closeOnExit);
}

export function createPdfRenderer(): PdfRenderer {
	return {
		async render(url: string): Promise<Uint8Array> {
			let page: Page | undefined;
			let timedOut = false;
			let timer: ReturnType<typeof setTimeout> | undefined;
			try {
				const browser = await getBrowser();
				const work = (async () => {
					const opened = await browser.newPage();
					page = opened;
					if (timedOut) {
						await opened.close().catch(() => {});
						throw new PdfUnavailableError("PDF render timed out");
					}
					await opened.goto(url, {
						waitUntil: "networkidle0",
						timeout: PDF_NAVIGATION_TIMEOUT_MS,
					});
					await opened.emulateMediaType("print");
					const pdf = await opened.pdf({
						format: "A4",
						printBackground: true,
						preferCSSPageSize: true,
					});
					return new Uint8Array(pdf);
				})();
				const timeout = new Promise<never>((_, reject) => {
					timer = setTimeout(() => {
						timedOut = true;
						void page?.close().catch(() => {});
						reject(new PdfUnavailableError("PDF render timed out"));
					}, PDF_RENDER_TIMEOUT_MS);
				});
				return await Promise.race([work, timeout]);
			} catch (error) {
				if (error instanceof PdfUnavailableError) throw error;
				throw new PdfUnavailableError("Chromium failed to render the PDF");
			} finally {
				if (timer) clearTimeout(timer);
				await page?.close().catch(() => {});
			}
		},
	};
}

export async function renderProfilePdf(renderer: PdfRenderer, url: string): Promise<Uint8Array> {
	try {
		return await renderer.render(url);
	} catch (error) {
		if (error instanceof PdfUnavailableError) throw error;
		throw new PdfUnavailableError("PDF renderer is unavailable");
	}
}

export function renderPdfResponse(bytes: Uint8Array, filename: string): Response {
	const body = new Uint8Array(bytes.byteLength);
	body.set(bytes);
	return new Response(body, {
		headers: {
			"cache-control": "no-store",
			"content-disposition": `attachment; filename="${filename}.pdf"`,
			"content-type": "application/pdf",
			"x-robots-tag": "noindex",
		},
	});
}

export function pdfUnavailableResponse(): Response {
	return Response.json(
		{ error: "PDF_UNAVAILABLE" },
		{ status: 503, headers: { "cache-control": "no-store" } },
	);
}

export async function renderProfilePdfResponse(
	renderer: PdfRenderer,
	url: string,
	filename: string,
): Promise<Response> {
	try {
		const bytes = await renderProfilePdf(renderer, url);
		return renderPdfResponse(bytes, filename);
	} catch (error) {
		if (error instanceof PdfUnavailableError) return pdfUnavailableResponse();
		throw error;
	}
}
