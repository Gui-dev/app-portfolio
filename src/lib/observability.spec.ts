import { describe, expect, it, vi } from "vitest";
import type { LogSink } from "./logger";
import { createObservability } from "./observability";

function createSink() {
	const lines: string[] = [];
	const sink: LogSink = { write: (line) => lines.push(line) };
	return { lines, sink };
}

function createFetchMock() {
	return vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
}

describe("createObservability", () => {
	it("should use a noop reporter and not call fetch when no errorReportingUrl is configured", async () => {
		const fetchMock = createFetchMock();
		const { sink } = createSink();
		const { errorReporter } = createObservability({ sink, fetch: fetchMock });

		await expect(
			errorReporter.capture(new Error("boom"), { requestId: "req-1" }),
		).resolves.toBeUndefined();

		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("should send reports through the HTTP reporter when an errorReportingUrl is configured", async () => {
		const fetchMock = createFetchMock();
		const { sink } = createSink();
		const { errorReporter } = createObservability({
			sink,
			errorReportingUrl: "https://errors.example.com/report",
			errorReportingToken: "secret-token",
			fetch: fetchMock,
		});

		await errorReporter.capture(new Error("boom"));

		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0] ?? [];
		expect(url).toBe("https://errors.example.com/report");
		expect(init?.headers).toMatchObject({
			"content-type": "application/json",
			authorization: "Bearer secret-token",
		});
	});

	it("should expose a logger that writes to the provided sink at the configured level", () => {
		const { lines, sink } = createSink();
		const { logger } = createObservability({
			sink,
			level: "warn",
			now: () => new Date("2026-01-02T03:04:05.678Z"),
		});

		logger.info("filtered");
		logger.warn("kept", { path: "/dashboard" });

		expect(lines).toHaveLength(1);
		expect(JSON.parse(lines[0] ?? "null")).toMatchObject({
			level: "warn",
			message: "kept",
			timestamp: "2026-01-02T03:04:05.678Z",
			context: { path: "/dashboard" },
		});
	});
});
