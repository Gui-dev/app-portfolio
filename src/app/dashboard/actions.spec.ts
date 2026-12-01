import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileWithRelations } from "@/lib/db/schema";
import type { ProfileDraft } from "@/lib/validation/profile";

const sessionState = vi.hoisted(() => ({
	user: null as { id: string; email: string; name: string; emailVerified: boolean } | null,
}));
vi.mock("@/lib/auth", () => ({
	auth: {
		api: {
			getSession: vi.fn(async () => (sessionState.user ? { user: sessionState.user } : null)),
		},
	},
}));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));

const { ensureProfile, saveProfileDraft, publishProfile, unpublishProfile } = vi.hoisted(() => ({
	ensureProfile: vi.fn(),
	saveProfileDraft: vi.fn(),
	publishProfile: vi.fn(),
	unpublishProfile: vi.fn(),
}));
vi.mock("@/lib/profile-service", () => ({
	ensureProfile,
	saveProfileDraft,
	publishProfile,
	unpublishProfile,
}));

import {
	ensureProfileForUser,
	publishProfile as publishProfileAction,
	saveProfileDraft as saveProfileDraftAction,
	unpublishProfile as unpublishProfileAction,
} from "./actions";

function makeProfile(overrides: Partial<ProfileWithRelations> = {}): ProfileWithRelations {
	return {
		id: "profile-id",
		userId: "user-id",
		slug: "bruce-wayne",
		fullName: "Bruce Wayne",
		headline: "Vigilante",
		bio: "I am Batman.",
		location: "Gotham",
		contactEmail: "bruce@wayne.dev",
		githubUrl: "https://github.com/brucewayne",
		linkedinUrl: "https://linkedin.com/in/brucewayne",
		monogramStyle: "gradient",
		template: "modern",
		colorMode: "dark",
		revision: 0,
		isPublished: false,
		publishedAt: null,
		createdAt: new Date("2026-01-01T00:00:00.000Z"),
		updatedAt: new Date("2026-01-01T00:00:00.000Z"),
		experiences: [],
		projects: [],
		skills: [],
		...overrides,
	};
}

function makeDraft(overrides: Partial<ProfileDraft> = {}): ProfileDraft {
	return {
		fullName: "Bruce Wayne",
		headline: "Vigilante",
		bio: "I am Batman.",
		location: "Gotham",
		contactEmail: "bruce@wayne.dev",
		githubUrl: "https://github.com/brucewayne",
		linkedinUrl: "https://linkedin.com/in/brucewayne",
		monogramStyle: "gradient",
		template: "modern",
		colorMode: "dark",
		slug: "bruce-wayne",
		experiences: [],
		projects: [],
		skills: [],
		...overrides,
	};
}

const signedInUser = {
	id: "user-id",
	email: "bruce@wayne.dev",
	name: "Bruce Wayne",
	emailVerified: true,
};

describe("dashboard action wrappers", () => {
	beforeEach(() => {
		sessionState.user = signedInUser;
		ensureProfile.mockReset();
		saveProfileDraft.mockReset();
		publishProfile.mockReset();
		unpublishProfile.mockReset();

		ensureProfile.mockResolvedValue(makeProfile());
		saveProfileDraft.mockResolvedValue({ ok: true, profile: makeProfile() });
		publishProfile.mockResolvedValue({ ok: true, profile: makeProfile({ isPublished: true }) });
		unpublishProfile.mockResolvedValue({ ok: true, profile: makeProfile() });
	});

	describe("unauthenticated calls", () => {
		beforeEach(() => {
			sessionState.user = null;
		});

		it("should reject saveProfileDraft without calling the service", async () => {
			await expect(saveProfileDraftAction(makeDraft())).rejects.toThrow("Unauthorized");
			expect(saveProfileDraft).not.toHaveBeenCalled();
		});

		it("should reject publishProfile without calling the service", async () => {
			await expect(publishProfileAction()).rejects.toThrow("Unauthorized");
			expect(publishProfile).not.toHaveBeenCalled();
		});

		it("should reject unpublishProfile without calling the service", async () => {
			await expect(unpublishProfileAction()).rejects.toThrow("Unauthorized");
			expect(unpublishProfile).not.toHaveBeenCalled();
		});

		it("should reject ensureProfileForUser without calling the service", async () => {
			await expect(
				ensureProfileForUser("user-id", "bruce@wayne.dev", "Bruce Wayne"),
			).rejects.toThrow("Unauthorized");
			expect(ensureProfile).not.toHaveBeenCalled();
		});
	});

	it("should delegate saveProfileDraft with the session identity and return the result", async () => {
		const draft = makeDraft({ headline: "Novo headline" });
		const serviceResult = {
			ok: true as const,
			profile: makeProfile({ headline: "Novo headline" }),
		};
		saveProfileDraft.mockResolvedValue(serviceResult);

		const result = await saveProfileDraftAction(draft);

		expect(saveProfileDraft).toHaveBeenCalledWith({
			userId: "user-id",
			email: "bruce@wayne.dev",
			name: "Bruce Wayne",
			draft,
		});
		expect(result).toBe(serviceResult);
	});

	it("should delegate saveProfileDraft with the expected revision", async () => {
		const draft = makeDraft({ headline: "Novo headline" });
		const serviceResult = {
			ok: false as const,
			error: "O perfil foi alterado em outra sessão.",
			conflict: { profile: makeProfile({ headline: "Outra sessão" }) },
		};
		saveProfileDraft.mockResolvedValue(serviceResult);

		const result = await saveProfileDraftAction(draft, 4);

		expect(saveProfileDraft).toHaveBeenCalledWith({
			userId: "user-id",
			email: "bruce@wayne.dev",
			name: "Bruce Wayne",
			draft,
			expectedRevision: 4,
		});
		expect(result).toBe(serviceResult);
	});

	it("should delegate saveProfileDraft without a revision when none is given", async () => {
		const draft = makeDraft({ headline: "Novo headline" });
		const serviceResult = {
			ok: true as const,
			profile: makeProfile({ headline: "Novo headline" }),
		};
		saveProfileDraft.mockResolvedValue(serviceResult);

		const result = await saveProfileDraftAction(draft);

		expect(saveProfileDraft).toHaveBeenCalledTimes(1);
		const params = saveProfileDraft.mock.calls[0]?.[0];
		expect(params).toMatchObject({
			userId: "user-id",
			email: "bruce@wayne.dev",
			name: "Bruce Wayne",
			draft,
		});
		expect(params?.expectedRevision).toBeUndefined();
		expect(result).toBe(serviceResult);
	});

	it("should delegate publishProfile with the session user id and return the result", async () => {
		const serviceResult = { ok: true as const, profile: makeProfile({ isPublished: true }) };
		publishProfile.mockResolvedValue(serviceResult);

		const result = await publishProfileAction();

		expect(publishProfile).toHaveBeenCalledWith({ userId: "user-id" });
		expect(result).toBe(serviceResult);
	});

	it("should delegate unpublishProfile with the session user id and return the result", async () => {
		const serviceResult = { ok: true as const, profile: makeProfile() };
		unpublishProfile.mockResolvedValue(serviceResult);

		const result = await unpublishProfileAction();

		expect(unpublishProfile).toHaveBeenCalledWith({ userId: "user-id" });
		expect(result).toBe(serviceResult);
	});

	it("should delegate ensureProfileForUser when the session id matches", async () => {
		const profile = makeProfile();
		ensureProfile.mockResolvedValue(profile);

		const result = await ensureProfileForUser("user-id", "bruce@wayne.dev", "Bruce Wayne");

		expect(ensureProfile).toHaveBeenCalledWith({
			userId: "user-id",
			email: "bruce@wayne.dev",
			name: "Bruce Wayne",
		});
		expect(result).toBe(profile);
	});

	it("should reject ensureProfileForUser for another user without calling the service", async () => {
		await expect(
			ensureProfileForUser("other-user", "bruce@wayne.dev", "Bruce Wayne"),
		).rejects.toThrow("Unauthorized");
		expect(ensureProfile).not.toHaveBeenCalled();
	});
});
