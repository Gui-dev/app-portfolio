import { describe, expect, it, vi } from "vitest";
import { REQUEST_ID_HEADER, resolveRequestId } from "./request-id";

function headersWith(value: string | null): Headers {
	return { get: () => value } as unknown as Headers;
}

describe("resolveRequestId", () => {
	it("should accept and trim a valid incoming request id", () => {
		expect(resolveRequestId(headersWith("  abc-123._:  "))).toBe("abc-123._:");
	});

	it("should accept a valid id of exactly 128 characters", () => {
		const value = "a".repeat(128);

		expect(resolveRequestId(headersWith(value))).toBe(value);
	});

	it("should generate an id when the header is missing", () => {
		const generate = vi.fn(() => "generated-id");

		expect(resolveRequestId(headersWith(null), { generate })).toBe("generated-id");
		expect(generate).toHaveBeenCalledTimes(1);
	});

	it("should generate a UUID when no generator is injected", () => {
		expect(resolveRequestId(headersWith(null))).toMatch(
			/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
		);
	});

	it("should generate an id when the value contains spaces, newlines or is too long", () => {
		const generate = () => "generated-id";
		const invalidValues = ["abc def", "abc\ndef", "abc\r\nx-injected: true", "a".repeat(129)];

		for (const value of invalidValues) {
			expect(resolveRequestId(headersWith(value), { generate })).toBe("generated-id");
		}
	});

	it("should export the request id header name", () => {
		expect(REQUEST_ID_HEADER).toBe("x-request-id");
	});
});
