import { describe, expect, it } from "vitest";
import { createLogger, type LogSink, serializeError } from "./logger";

const NOW = new Date("2026-01-02T03:04:05.678Z");

function createSink() {
	const lines: string[] = [];
	const sink: LogSink = { write: (line) => lines.push(line) };
	return { lines, sink };
}

describe("createLogger", () => {
	it("should write one JSON line with level, message, timestamp, requestId, context and serialized error", () => {
		const { lines, sink } = createSink();
		const logger = createLogger({ sink, now: () => NOW, requestId: "req-1" });

		logger.error("Request failed", { path: "/dashboard" }, new Error("boom"));

		expect(lines).toHaveLength(1);
		const record = JSON.parse(lines[0] ?? "null");
		expect(record).toMatchObject({
			level: "error",
			message: "Request failed",
			timestamp: "2026-01-02T03:04:05.678Z",
			requestId: "req-1",
			context: { path: "/dashboard" },
			error: { name: "Error", message: "boom" },
		});
		expect(typeof record.error.stack).toBe("string");
	});

	it("should omit requestId, context and error when absent", () => {
		const { lines, sink } = createSink();
		const logger = createLogger({ sink, now: () => NOW });

		logger.info("Hello");

		expect(lines).toHaveLength(1);
		const record = JSON.parse(lines[0] ?? "null");
		expect(record).toEqual({
			level: "info",
			message: "Hello",
			timestamp: "2026-01-02T03:04:05.678Z",
		});
		expect(record).not.toHaveProperty("requestId");
		expect(record).not.toHaveProperty("context");
		expect(record).not.toHaveProperty("error");
	});

	it("should filter records below the configured level", () => {
		const { lines, sink } = createSink();
		const logger = createLogger({ sink, level: "warn", now: () => NOW });

		logger.debug("debug");
		logger.info("info");
		logger.warn("warn");
		logger.error("error");

		expect(lines).toHaveLength(2);
		expect(JSON.parse(lines[0] ?? "null")).toMatchObject({ level: "warn", message: "warn" });
		expect(JSON.parse(lines[1] ?? "null")).toMatchObject({ level: "error", message: "error" });
	});

	it("should default to the info level", () => {
		const { lines, sink } = createSink();
		const logger = createLogger({ sink, now: () => NOW });

		logger.debug("debug");
		logger.info("info");

		expect(lines).toHaveLength(1);
		expect(JSON.parse(lines[0] ?? "null")).toMatchObject({ level: "info", message: "info" });
	});

	it("should bind requestId through child without mutating the parent", () => {
		const { lines, sink } = createSink();
		const parent = createLogger({ sink, now: () => NOW });
		const child = parent.child({ requestId: "req-2" });

		child.info("child record");
		parent.info("parent record");

		expect(lines).toHaveLength(2);
		expect(JSON.parse(lines[0] ?? "null")).toMatchObject({ requestId: "req-2" });
		expect(JSON.parse(lines[1] ?? "null")).not.toHaveProperty("requestId");
	});

	it("should serialize non-Error values as UnknownError", () => {
		const { lines, sink } = createSink();
		const logger = createLogger({ sink, now: () => NOW });

		logger.error("Query failed", undefined, "connection reset");

		expect(lines).toHaveLength(1);
		expect(JSON.parse(lines[0] ?? "null")).toMatchObject({
			error: { name: "UnknownError", message: "connection reset" },
		});
	});
});

describe("serializeError", () => {
	it("should serialize Error instances with name, message and stack", () => {
		const error = new Error("boom");

		const serialized = serializeError(error);

		expect(serialized).toMatchObject({ name: "Error", message: "boom" });
		expect(serialized.stack).toBe(error.stack);
	});

	it("should serialize non-Error values as UnknownError", () => {
		expect(serializeError({ code: 42 })).toEqual({
			name: "UnknownError",
			message: "[object Object]",
		});
	});
});
