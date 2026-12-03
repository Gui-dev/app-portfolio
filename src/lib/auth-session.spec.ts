import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));

import { getSessionUser } from "./auth-session";

describe("getSessionUser", () => {
	beforeEach(() => {
		getSession.mockReset();
	});

	it("should return the authenticated user", async () => {
		const user = { id: "user-1", email: "marina@example.com", name: "Marina" };
		getSession.mockResolvedValue({ user });

		await expect(getSessionUser()).resolves.toBe(user);
		expect(getSession).toHaveBeenCalledWith({ headers: expect.any(Headers) });
	});

	it("should return null without a session", async () => {
		getSession.mockResolvedValue(null);

		await expect(getSessionUser()).resolves.toBeNull();
	});
});
