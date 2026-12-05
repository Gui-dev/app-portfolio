import { describe, expect, it, vi } from "vitest";
import { createDeleteAccountAction, type DeleteAccountDeps } from "@/lib/delete-account";

const USER_ID = "user-1";
const PROFILE_ID = "profile-1";
const CURRENT_SLUG = "marina-souza";

function fakeDeps(overrides: Partial<DeleteAccountDeps> = {}): DeleteAccountDeps {
	const requestHeaders = new Headers();
	return {
		getHeaders: vi.fn(async () => requestHeaders),
		getSession: vi.fn(async () => ({ user: { id: USER_ID } })),
		deleteUser: vi.fn(async () => ({ status: true })),
		getProfileForUser: vi.fn(async () => ({ id: PROFILE_ID, slug: CURRENT_SLUG })),
		listHistoricalSlugs: vi.fn(async () => []),
		revalidatePath: vi.fn(),
		...overrides,
	};
}

function deleteAccountWith(deps: DeleteAccountDeps, slug = CURRENT_SLUG) {
	return createDeleteAccountAction(deps)({ slug });
}

describe("createDeleteAccountAction", () => {
	it("should reject unauthenticated calls without touching the profile or deleting", async () => {
		const deps = fakeDeps({ getSession: vi.fn(async () => null) });

		const result = await deleteAccountWith(deps);

		expect(result).toEqual({ ok: false, error: "UNAUTHORIZED" });
		expect(deps.getProfileForUser).not.toHaveBeenCalled();
		expect(deps.listHistoricalSlugs).not.toHaveBeenCalled();
		expect(deps.deleteUser).not.toHaveBeenCalled();
		expect(deps.revalidatePath).not.toHaveBeenCalled();
	});

	it("should reject a blank confirmation before looking up the profile", async () => {
		const deps = fakeDeps();

		const result = await deleteAccountWith(deps, "   ");

		expect(result).toEqual({ ok: false, error: "INVALID_CONFIRMATION" });
		expect(deps.getProfileForUser).not.toHaveBeenCalled();
		expect(deps.listHistoricalSlugs).not.toHaveBeenCalled();
		expect(deps.deleteUser).not.toHaveBeenCalled();
		expect(deps.revalidatePath).not.toHaveBeenCalled();
	});

	it("should check the session before parsing the confirmation", async () => {
		const deps = fakeDeps({ getSession: vi.fn(async () => null) });

		const result = await deleteAccountWith(deps, "   ");

		expect(result).toEqual({ ok: false, error: "UNAUTHORIZED" });
		expect(deps.getProfileForUser).not.toHaveBeenCalled();
		expect(deps.deleteUser).not.toHaveBeenCalled();
		expect(deps.revalidatePath).not.toHaveBeenCalled();
	});

	it("should reject a user without a profile", async () => {
		const deps = fakeDeps({ getProfileForUser: vi.fn(async () => null) });

		const result = await deleteAccountWith(deps);

		expect(result).toEqual({ ok: false, error: "INVALID_CONFIRMATION" });
		expect(deps.listHistoricalSlugs).not.toHaveBeenCalled();
		expect(deps.deleteUser).not.toHaveBeenCalled();
		expect(deps.revalidatePath).not.toHaveBeenCalled();
	});

	it("should reject a profile without a slug", async () => {
		const deps = fakeDeps({
			getProfileForUser: vi.fn(async () => ({ id: PROFILE_ID, slug: null })),
		});

		const result = await deleteAccountWith(deps);

		expect(result).toEqual({ ok: false, error: "INVALID_CONFIRMATION" });
		expect(deps.listHistoricalSlugs).not.toHaveBeenCalled();
		expect(deps.deleteUser).not.toHaveBeenCalled();
		expect(deps.revalidatePath).not.toHaveBeenCalled();
	});

	it("should reject a confirmation that does not match the profile slug", async () => {
		const deps = fakeDeps();

		const result = await deleteAccountWith(deps, "someone-else");

		expect(result).toEqual({ ok: false, error: "INVALID_CONFIRMATION" });
		expect(deps.listHistoricalSlugs).not.toHaveBeenCalled();
		expect(deps.deleteUser).not.toHaveBeenCalled();
		expect(deps.revalidatePath).not.toHaveBeenCalled();
	});

	it("should trim the confirmation and look up the session user's profile", async () => {
		const deps = fakeDeps();

		const result = await deleteAccountWith(deps, " marina-souza ");

		expect(result).toEqual({ ok: true });
		expect(deps.getProfileForUser).toHaveBeenCalledWith(USER_ID);
		expect(deps.getProfileForUser).toHaveBeenCalledTimes(1);
	});

	it.each([
		["a body code SESSION_EXPIRED", { body: { code: "SESSION_EXPIRED" } }],
		["a body code SESSION_NOT_FRESH", { body: { code: "SESSION_NOT_FRESH" } }],
		["a top-level code SESSION_EXPIRED", { code: "SESSION_EXPIRED" }],
		["a top-level code SESSION_NOT_FRESH", { code: "SESSION_NOT_FRESH" }],
	])("should ask for a fresh session when deleteUser fails with %s", async (_label, error) => {
		const deps = fakeDeps({
			deleteUser: vi.fn(async () => {
				throw error;
			}),
		});

		const result = await deleteAccountWith(deps);

		expect(result).toEqual({ ok: false, error: "SESSION_EXPIRED" });
		expect(deps.deleteUser).toHaveBeenCalledTimes(1);
		expect(deps.revalidatePath).not.toHaveBeenCalled();
	});

	it.each([
		["an Error", new Error("boom")],
		["a thrown string", "boom"],
		["a thrown null", null],
		["a non-string body code", { body: { code: 42 } }],
		["a body without a code", { body: { message: "failed" } }],
		["a non-object body", { body: "failed" }],
		["a non-string top-level code", { code: 42 }],
		["an unknown body code", { body: { code: "INTERNAL_ERROR" } }],
	])("should report DELETE_FAILED for %s", async (_label, error) => {
		const deps = fakeDeps({
			deleteUser: vi.fn(async () => {
				throw error;
			}),
		});

		const result = await deleteAccountWith(deps);

		expect(result).toEqual({ ok: false, error: "DELETE_FAILED" });
		expect(deps.deleteUser).toHaveBeenCalledTimes(1);
		expect(deps.revalidatePath).not.toHaveBeenCalled();
	});

	it("should prefer the body code over the top-level code", async () => {
		const deps = fakeDeps({
			deleteUser: vi.fn(async () => {
				throw { body: { code: "SESSION_EXPIRED" }, code: "OTHER" };
			}),
		});

		const result = await deleteAccountWith(deps);

		expect(result).toEqual({ ok: false, error: "SESSION_EXPIRED" });
		expect(deps.revalidatePath).not.toHaveBeenCalled();
	});

	it("should snapshot the headers once and reuse them for session and deletion", async () => {
		const requestHeaders = new Headers();
		const deps = fakeDeps({ getHeaders: vi.fn(async () => requestHeaders) });

		const result = await deleteAccountWith(deps);

		expect(result).toEqual({ ok: true });
		expect(deps.getHeaders).toHaveBeenCalledTimes(1);
		expect(deps.getSession).toHaveBeenCalledTimes(1);
		expect(deps.deleteUser).toHaveBeenCalledTimes(1);

		const sessionHeaders = vi.mocked(deps.getSession).mock.calls[0]?.[0];
		const deleteHeaders = vi.mocked(deps.deleteUser).mock.calls[0]?.[0];

		expect(sessionHeaders).toBe(requestHeaders);
		expect(deleteHeaders).toBe(requestHeaders);
	});

	it("should look up the history before deleting the user", async () => {
		const deps = fakeDeps();

		const result = await deleteAccountWith(deps);

		expect(result).toEqual({ ok: true });
		expect(deps.listHistoricalSlugs).toHaveBeenCalledWith(PROFILE_ID);
		expect(vi.mocked(deps.listHistoricalSlugs).mock.invocationCallOrder[0]).toBeLessThan(
			vi.mocked(deps.deleteUser).mock.invocationCallOrder[0],
		);
	});

	it.each([
		["one historical slug", ["marina-old"], ["/marina-souza", "/marina-old"]],
		[
			"two historical slugs",
			["marina-old", "marina-older"],
			["/marina-souza", "/marina-old", "/marina-older"],
		],
		["no historical slugs", [], ["/marina-souza"]],
	])("should revalidate in order with %s", async (_label, historicalSlugs, expected) => {
		const deps = fakeDeps({ listHistoricalSlugs: vi.fn(async () => historicalSlugs) });

		const result = await deleteAccountWith(deps);

		expect(result).toEqual({ ok: true });
		expect(vi.mocked(deps.revalidatePath).mock.calls).toEqual([
			...expected.map((path) => [path]),
			["/explore"],
			["/sitemap.xml"],
		]);
	});
});
