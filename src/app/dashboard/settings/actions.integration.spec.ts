import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db/client";
import { profiles, slugHistory, user } from "@/lib/db/schema";
import { resetDatabase } from "@/lib/db/test-helpers";

const sessionState = vi.hoisted(() => ({
	user: null as { id: string; email: string; name: string; emailVerified: boolean } | null,
}));

const { deleteUser, revalidatePath } = vi.hoisted(() => ({
	deleteUser: vi.fn(),
	revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
	auth: {
		api: {
			deleteUser,
			getSession: vi.fn(async () => (sessionState.user ? { user: sessionState.user } : null)),
		},
	},
}));

vi.mock("next/headers", () => ({
	headers: vi.fn(async () => new Headers()),
}));

vi.mock("next/cache", () => ({
	revalidatePath,
}));

import { deleteAccount } from "./actions";

async function seedUser(overrides: Partial<typeof user.$inferInsert> = {}) {
	const id = overrides.id ?? crypto.randomUUID();
	const row = {
		id,
		name: "Test User",
		email: `${id}@example.com`,
		emailVerified: true,
		...overrides,
	};
	await db.insert(user).values(row);
	sessionState.user = {
		id: row.id,
		email: row.email,
		name: row.name,
		emailVerified: row.emailVerified ?? true,
	};
	return row;
}

async function seedProfile(
	userId: string,
	slug: string,
	historicalSlugs: string[] = [],
): Promise<{ id: string }> {
	const [profile] = await db
		.insert(profiles)
		.values({
			userId,
			slug,
			fullName: "Marina Souza",
			contactEmail: "marina@example.com",
		})
		.returning();
	if (!profile) throw new Error("Failed to seed profile");

	for (const historical of historicalSlugs) {
		await db.insert(slugHistory).values({ profileId: profile.id, slug: historical });
	}

	return profile;
}

describe("deleteAccount", () => {
	beforeEach(async () => {
		await resetDatabase();
		deleteUser.mockReset();
		revalidatePath.mockClear();
		sessionState.user = null;
	});

	it("should reject unauthenticated calls without deleting anything", async () => {
		const result = await deleteAccount({ slug: "marina-souza" });

		expect(result).toEqual({ ok: false, error: "UNAUTHORIZED" });
		expect(deleteUser).not.toHaveBeenCalled();
		expect(revalidatePath).not.toHaveBeenCalled();
	});

	it("should reject an empty confirmation", async () => {
		const u = await seedUser();
		await seedProfile(u.id, "marina-souza");

		const result = await deleteAccount({ slug: "   " });

		expect(result).toEqual({ ok: false, error: "INVALID_CONFIRMATION" });
		expect(deleteUser).not.toHaveBeenCalled();
	});

	it("should reject a user without a profile", async () => {
		await seedUser();

		const result = await deleteAccount({ slug: "marina-souza" });

		expect(result).toEqual({ ok: false, error: "INVALID_CONFIRMATION" });
		expect(deleteUser).not.toHaveBeenCalled();
	});

	it("should reject a slug that does not match the profile", async () => {
		const u = await seedUser();
		await seedProfile(u.id, "marina-souza");

		const result = await deleteAccount({ slug: "someone-else" });

		expect(result).toEqual({ ok: false, error: "INVALID_CONFIRMATION" });
		expect(deleteUser).not.toHaveBeenCalled();
	});

	it.each([
		["a body code SESSION_EXPIRED", { body: { code: "SESSION_EXPIRED" } }],
		["a body code SESSION_NOT_FRESH", { body: { code: "SESSION_NOT_FRESH" } }],
		["a top-level code SESSION_EXPIRED", { code: "SESSION_EXPIRED" }],
		["a top-level code SESSION_NOT_FRESH", { code: "SESSION_NOT_FRESH" }],
	])("should ask for a fresh session when deleteUser fails with %s", async (_label, error) => {
		const u = await seedUser();
		await seedProfile(u.id, "marina-souza");
		deleteUser.mockRejectedValue(error);

		const result = await deleteAccount({ slug: "marina-souza" });

		expect(result).toEqual({ ok: false, error: "SESSION_EXPIRED" });
		expect(revalidatePath).not.toHaveBeenCalled();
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
		const u = await seedUser();
		await seedProfile(u.id, "marina-souza");
		deleteUser.mockRejectedValue(error);

		const result = await deleteAccount({ slug: "marina-souza" });

		expect(result).toEqual({ ok: false, error: "DELETE_FAILED" });
		expect(revalidatePath).not.toHaveBeenCalled();
	});

	it("should delete the account and revalidate the public paths", async () => {
		const u = await seedUser();
		await seedProfile(u.id, "marina-souza");
		deleteUser.mockResolvedValue({ status: true });

		const result = await deleteAccount({ slug: "marina-souza" });

		expect(result).toEqual({ ok: true });
		expect(deleteUser).toHaveBeenCalledWith({ headers: expect.any(Headers), body: {} });
		expect(revalidatePath.mock.calls).toEqual([["/marina-souza"], ["/explore"], ["/sitemap.xml"]]);
	});

	it("should revalidate a single historical slug after deletion", async () => {
		const u = await seedUser();
		await seedProfile(u.id, "marina-souza", ["marina-old"]);
		deleteUser.mockResolvedValue({ status: true });

		const result = await deleteAccount({ slug: "marina-souza" });

		expect(result).toEqual({ ok: true });
		expect(revalidatePath.mock.calls).toEqual([
			["/marina-souza"],
			["/marina-old"],
			["/explore"],
			["/sitemap.xml"],
		]);
	});

	it("should revalidate every historical slug after deletion", async () => {
		const u = await seedUser();
		await seedProfile(u.id, "marina-souza", ["marina-old", "marina-older"]);
		deleteUser.mockResolvedValue({ status: true });

		const result = await deleteAccount({ slug: "marina-souza" });

		expect(result).toEqual({ ok: true });
		expect(revalidatePath.mock.calls).toEqual([
			["/marina-souza"],
			["/marina-old"],
			["/marina-older"],
			["/explore"],
			["/sitemap.xml"],
		]);
	});
});
