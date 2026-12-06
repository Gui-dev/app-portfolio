import type { Instrumentation } from "next";
import { REQUEST_ID_HEADER, resolveRequestId } from "@/lib/request-id";

let observabilityPromise: Promise<import("@/lib/observability").Observability> | undefined;

async function getObservability() {
	if (!observabilityPromise) {
		observabilityPromise = (async () => {
			const [{ env }, { createObservability }] = await Promise.all([
				import("@/lib/env"),
				import("@/lib/observability"),
			]);
			return createObservability({
				level: env.LOG_LEVEL,
				sink: { write: (line) => process.stdout.write(`${line}\n`) },
				errorReportingUrl: env.ERROR_REPORTING_URL,
				errorReportingToken: env.ERROR_REPORTING_TOKEN,
			});
		})().catch((error: unknown) => {
			observabilityPromise = undefined;
			throw error;
		});
	}
	return observabilityPromise;
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
	if (process.env.NEXT_RUNTIME !== "nodejs") return;

	try {
		const headers = new Headers();
		const raw = request.headers[REQUEST_ID_HEADER];
		if (Array.isArray(raw)) {
			for (const value of raw) headers.append(REQUEST_ID_HEADER, value);
		} else if (raw) {
			headers.set(REQUEST_ID_HEADER, raw);
		}
		const requestId = resolveRequestId(headers);
		const path = request.path.replace(/[?#].*$/, "") || "/";

		const { logger, errorReporter } = await getObservability();
		logger.child({ requestId }).error(
			"Unhandled request error",
			{
				path,
				method: request.method,
				routerKind: context.routerKind,
				routeType: context.routeType,
				routePath: context.routePath,
			},
			error,
		);
		await errorReporter.capture(error, {
			requestId,
			path,
			method: request.method,
			routePath: context.routePath,
			routeType: context.routeType,
		});
	} catch {
		// Observability must never turn a handled error report into another failure.
		process.stderr.write("Failed to report request error\n");
	}
};
