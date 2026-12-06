import { type Logger, serializeError } from "./logger";

export interface ErrorReportContext {
	requestId?: string;
	path?: string;
	method?: string;
	routePath?: string;
	routeType?: string;
	[key: string]: unknown;
}

export interface ErrorReporter {
	capture(error: unknown, context?: ErrorReportContext): Promise<void>;
}

export function createNoopErrorReporter(): ErrorReporter {
	return {
		capture: async () => {},
	};
}

export interface HttpErrorReporterOptions {
	url: string;
	token?: string;
	fetch?: typeof fetch;
	logger?: Pick<Logger, "warn">;
	now?: () => Date;
	timeoutMs?: number;
}

interface ErrorReportPayload {
	timestamp: string;
	error: ReturnType<typeof serializeError>;
	context?: ErrorReportContext;
}

export function createHttpErrorReporter({
	url,
	token,
	fetch: fetchImpl = fetch,
	logger,
	now = () => new Date(),
	timeoutMs = 3000,
}: HttpErrorReporterOptions): ErrorReporter {
	return {
		async capture(error, context) {
			try {
				const payload: ErrorReportPayload = {
					timestamp: now().toISOString(),
					error: serializeError(error),
				};
				if (context !== undefined) payload.context = context;

				const headers: Record<string, string> = { "content-type": "application/json" };
				if (token !== undefined) headers.authorization = `Bearer ${token}`;

				const response = await fetchImpl(url, {
					method: "POST",
					headers,
					body: JSON.stringify(payload),
					signal: AbortSignal.timeout(timeoutMs),
				});

				if (!response.ok) {
					logger?.warn("Error reporter rejected the report", { status: response.status });
				}
			} catch (reportError) {
				logger?.warn("Error reporter request failed", undefined, reportError);
			}
		},
	};
}
