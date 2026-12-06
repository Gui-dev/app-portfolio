import { afterEach, describe, expect, it, vi } from "vitest";
import { createHttpErrorReporter, createNoopErrorReporter } from "./error-reporter";

const URL = "https://errors.example.com/report";
const NOW = new Date("2026-01-02T03:04:05.678Z");

function createFetchMock(response: Response | Error = new Response(null, { status: 200 })) {
	return vi.fn<typeof fetch>(async () => {
		if (response instanceof Error) throw response;
		return response;
	});
}

function requestBody(fetchMock: ReturnType<typeof createFetchMock>) {
	const init = fetchMock.mock.calls[0]?.[1];
	return JSON.parse(String(init?.body));
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("createNoopErrorReporter", () => {
	it("should resolve without calling fetch", async () => {
		const fetchMock = vi.fn();
		vi.stubGlobal("fetch", fetchMock);

		await expect(createNoopErrorReporter().capture(new Error("boom"))).resolves.toBeUndefined();

		expect(fetchMock).not.toHaveBeenCalled();
	});
});

describe("createHttpErrorReporter", () => {
	it("should POST a JSON payload without an authorization header when no token is supplied", async () => {
		const fetchMock = createFetchMock();
		const reporter = createHttpErrorReporter({ url: URL, fetch: fetchMock, now: () => NOW });

		await reporter.capture(new Error("boom"), { requestId: "req-1", path: "/dashboard" });

		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0] ?? [];
		expect(url).toBe(URL);
		expect(init).toMatchObject({ method: "POST" });
		expect(init?.signal).toBeInstanceOf(AbortSignal);
		const headers = init?.headers as Record<string, string>;
		expect(headers["content-type"]).toContain("application/json");
		expect(headers.authorization).toBeUndefined();

		const body = requestBody(fetchMock);
		expect(body).toMatchObject({
			timestamp: "2026-01-02T03:04:05.678Z",
			error: { name: "Error", message: "boom" },
			context: { requestId: "req-1", path: "/dashboard" },
		});
		expect(typeof body.error.stack).toBe("string");
	});

	it("should add the bearer header when a token is supplied", async () => {
		const fetchMock = createFetchMock();
		const reporter = createHttpErrorReporter({
			url: URL,
			token: "secret-token",
			fetch: fetchMock,
		});

		await reporter.capture(new Error("boom"));

		const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
		expect(headers.authorization).toBe("Bearer secret-token");
	});

	it("should default to the global fetch when none is supplied", async () => {
		const fetchMock = createFetchMock();
		vi.stubGlobal("fetch", fetchMock);
		const reporter = createHttpErrorReporter({ url: URL });

		await reporter.capture(new Error("boom"));

		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("should swallow a rejected fetch and log a warning", async () => {
		const failure = new Error("network down");
		const fetchMock = createFetchMock(failure);
		const warn = vi.fn();
		const reporter = createHttpErrorReporter({
			url: URL,
			fetch: fetchMock,
			logger: { warn },
		});

		await expect(reporter.capture(new Error("boom"))).resolves.toBeUndefined();

		expect(warn).toHaveBeenCalledWith("Error reporter request failed", undefined, failure);
	});

	it("should swallow a fetch that throws synchronously and log a warning", async () => {
		const failure = new Error("fetch exploded");
		const fetchMock = vi.fn<typeof fetch>(() => {
			throw failure;
		});
		const warn = vi.fn();
		const reporter = createHttpErrorReporter({
			url: URL,
			fetch: fetchMock,
			logger: { warn },
		});

		await expect(reporter.capture(new Error("boom"))).resolves.toBeUndefined();

		expect(warn).toHaveBeenCalledWith("Error reporter request failed", undefined, failure);
	});

	it("should swallow a non-2xx response and log the status", async () => {
		const fetchMock = createFetchMock(new Response(null, { status: 503 }));
		const warn = vi.fn();
		const reporter = createHttpErrorReporter({
			url: URL,
			fetch: fetchMock,
			logger: { warn },
		});

		await expect(reporter.capture(new Error("boom"))).resolves.toBeUndefined();

		expect(warn).toHaveBeenCalledWith("Error reporter rejected the report", { status: 503 });
	});

	it("should serialize a non-Error value", async () => {
		const fetchMock = createFetchMock();
		const reporter = createHttpErrorReporter({ url: URL, fetch: fetchMock });

		await reporter.capture("connection reset");

		expect(requestBody(fetchMock).error).toEqual({
			name: "UnknownError",
			message: "connection reset",
		});
	});

	it("should resolve when JSON serialization fails on a circular context", async () => {
		const circularContext: Record<string, unknown> = {};
		circularContext.self = circularContext;
		const fetchMock = createFetchMock();
		const warn = vi.fn();
		const reporter = createHttpErrorReporter({
			url: URL,
			fetch: fetchMock,
			logger: { warn },
		});

		await expect(
			reporter.capture(new Error("boom"), { requestId: "req-1", circularContext }),
		).resolves.toBeUndefined();

		expect(fetchMock).not.toHaveBeenCalled();
		expect(warn).toHaveBeenCalledWith(
			"Error reporter request failed",
			undefined,
			expect.any(TypeError),
		);
	});
});
