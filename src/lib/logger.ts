export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

export type LogContext = Record<string, unknown>;

export interface LogRecord {
	level: LogLevel;
	message: string;
	timestamp: string;
	requestId?: string;
	context?: LogContext;
	error?: { name: string; message: string; stack?: string };
}

export interface LogSink {
	write(line: string): void;
}

export interface Logger {
	debug(message: string, context?: LogContext): void;
	info(message: string, context?: LogContext): void;
	warn(message: string, context?: LogContext, error?: unknown): void;
	error(message: string, context?: LogContext, error?: unknown): void;
	child(bindings: { requestId: string }): Logger;
}

export interface LoggerOptions {
	sink: LogSink;
	level?: LogLevel;
	requestId?: string;
	now?: () => Date;
}

const LEVEL_RANK: Record<LogLevel, number> = {
	debug: 10,
	info: 20,
	warn: 30,
	error: 40,
};

export function serializeError(error: unknown): { name: string; message: string; stack?: string } {
	if (error instanceof Error) {
		const serialized: { name: string; message: string; stack?: string } = {
			name: error.name,
			message: error.message,
		};
		if (error.stack !== undefined) serialized.stack = error.stack;
		return serialized;
	}
	return { name: "UnknownError", message: String(error) };
}

export function createLogger({
	sink,
	level = "info",
	requestId,
	now = () => new Date(),
}: LoggerOptions): Logger {
	const threshold = LEVEL_RANK[level];

	function write(
		recordLevel: LogLevel,
		message: string,
		context?: LogContext,
		error?: unknown,
	): void {
		if (LEVEL_RANK[recordLevel] < threshold) return;

		const record: LogRecord = {
			level: recordLevel,
			message,
			timestamp: now().toISOString(),
		};
		if (requestId !== undefined) record.requestId = requestId;
		if (context !== undefined) record.context = context;
		if (error !== undefined) record.error = serializeError(error);

		sink.write(JSON.stringify(record));
	}

	return {
		debug: (message, context) => write("debug", message, context),
		info: (message, context) => write("info", message, context),
		warn: (message, context, error) => write("warn", message, context, error),
		error: (message, context, error) => write("error", message, context, error),
		child: ({ requestId: childRequestId }) =>
			createLogger({ sink, level, requestId: childRequestId, now }),
	};
}
