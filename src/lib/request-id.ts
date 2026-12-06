export const REQUEST_ID_HEADER = "x-request-id";

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export function resolveRequestId(
	headers: Headers,
	{ generate = () => crypto.randomUUID() }: { generate?: () => string } = {},
): string {
	const incoming = headers.get(REQUEST_ID_HEADER);
	if (incoming !== null) {
		const trimmed = incoming.trim();
		if (REQUEST_ID_PATTERN.test(trimmed)) return trimmed;
	}
	return generate();
}
