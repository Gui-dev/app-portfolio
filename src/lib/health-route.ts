const JSON_HEADERS = {
	"content-type": "application/json",
	"cache-control": "no-store",
} as const;

export function createHealthHandler(): () => Response {
	return function handleHealth(): Response {
		return Response.json({ status: "ok" }, { headers: JSON_HEADERS });
	};
}

export interface ReadyRouteDeps {
	checkDatabase: () => Promise<unknown>;
}

export function createReadyHandler({ checkDatabase }: ReadyRouteDeps) {
	return async function handleReady(): Promise<Response> {
		try {
			await checkDatabase();
			return Response.json({ status: "ready" }, { headers: JSON_HEADERS });
		} catch {
			return Response.json({ status: "unavailable" }, { status: 503, headers: JSON_HEADERS });
		}
	};
}
