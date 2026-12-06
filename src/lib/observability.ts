import {
	createHttpErrorReporter,
	createNoopErrorReporter,
	type ErrorReporter,
} from "./error-reporter";
import { createLogger, type Logger, type LogLevel, type LogSink } from "./logger";

export interface ObservabilityOptions {
	sink: LogSink;
	level?: LogLevel;
	requestId?: string;
	now?: () => Date;
	errorReportingUrl?: string;
	errorReportingToken?: string;
	fetch?: typeof fetch;
	timeoutMs?: number;
}

export interface Observability {
	logger: Logger;
	errorReporter: ErrorReporter;
}

export function createObservability(options: ObservabilityOptions): Observability {
	const logger = createLogger({
		sink: options.sink,
		level: options.level,
		requestId: options.requestId,
		now: options.now,
	});

	const errorReporter = options.errorReportingUrl
		? createHttpErrorReporter({
				url: options.errorReportingUrl,
				token: options.errorReportingToken,
				fetch: options.fetch,
				logger,
				now: options.now,
				timeoutMs: options.timeoutMs,
			})
		: createNoopErrorReporter();

	return { logger, errorReporter };
}
