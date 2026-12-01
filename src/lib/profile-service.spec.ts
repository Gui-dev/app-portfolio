import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileWithRelations } from "@/lib/db/schema";
import type { ProfileDraft } from "@/lib/validation/profile";

const { getProfileById, getProfileForUser } = vi.hoisted(() => ({
	getProfileById: vi.fn(),
	getProfileForUser: vi.fn(),
}));
vi.mock("@/lib/db/queries", () => ({ getProfileById, getProfileForUser }));

const { ensureProfileAggregate, publishProfileById, saveProfileAggregate, unpublishProfileById } =
	vi.hoisted(() => ({
		ensureProfileAggregate: vi.fn(),
		publishProfileById: vi.fn(),
		saveProfileAggregate: vi.fn(),
		unpublishProfileById: vi.fn(),
	}));
vi.mock("@/lib/db/profile-repository", () => ({
	ensureProfileAggregate,
	publishProfileById,
	saveProfileAggregate,
	unpublishProfileById,
}));

const { revalidatePublishChange, revalidateSavedProfile } = vi.hoisted(() => ({
	revalidatePublishChange: vi.fn(),
	revalidateSavedProfile: vi.fn(),
}));
vi.mock("@/lib/profile-cache", () => ({ revalidatePublishChange, revalidateSavedProfile }));

import {
	ensureProfile,
	publishProfile,
	saveProfileDraft,
	unpublishProfile,
} from "./profile-service";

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

describe("profile service", () => {
	beforeEach(() => {
		getProfileById.mockReset();
		getProfileForUser.mockReset();
		ensureProfileAggregate.mockReset();
		publishProfileById.mockReset();
		saveProfileAggregate.mockReset();
		unpublishProfileById.mockReset();
		revalidatePublishChange.mockReset();
		revalidateSavedProfile.mockReset();

		getProfileById.mockResolvedValue(makeProfile());
		getProfileForUser.mockResolvedValue(makeProfile());
		ensureProfileAggregate.mockResolvedValue(makeProfile());
		publishProfileById.mockResolvedValue({ ok: true });
		saveProfileAggregate.mockResolvedValue({
			ok: true,
			profileId: "profile-id",
			oldSlug: "old-slug",
			slugChanged: true,
		});
		unpublishProfileById.mockResolvedValue(undefined);
		revalidatePublishChange.mockResolvedValue(undefined);
		revalidateSavedProfile.mockResolvedValue(undefined);
	});

	describe("ensureProfile", () => {
		it("should return the existing profile without creating one", async () => {
			const existing = makeProfile();
			getProfileForUser.mockResolvedValue(existing);

			const result = await ensureProfile({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
			});

			expect(result).toBe(existing);
			expect(getProfileForUser).toHaveBeenCalledWith("user-id");
			expect(ensureProfileAggregate).not.toHaveBeenCalled();
		});

		it("should create a profile when the user has none", async () => {
			getProfileForUser.mockResolvedValue(null);
			const created = makeProfile();
			ensureProfileAggregate.mockResolvedValue(created);

			const result = await ensureProfile({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
			});

			expect(result).toBe(created);
			expect(ensureProfileAggregate).toHaveBeenCalledWith({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
			});
		});
	});

	describe("saveProfileDraft", () => {
		it("should return field errors for an invalid payload without writing", async () => {
			const result = await saveProfileDraft({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
				draft: makeDraft({ contactEmail: "not-an-email" }),
			});

			expect(result.ok).toBe(false);
			if (result.ok) return;
			expect(result.fieldErrors?.contactEmail).toBeTruthy();
			expect(saveProfileAggregate).not.toHaveBeenCalled();
		});

		it("should return a slug field error for a reserved slug without writing", async () => {
			const result = await saveProfileDraft({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
				draft: makeDraft({ slug: "dashboard" }),
			});

			expect(result.ok).toBe(false);
			if (result.ok) return;
			expect(result.fieldErrors?.slug).toBe("Escolha um slug válido.");
			expect(saveProfileAggregate).not.toHaveBeenCalled();
		});

		it("should map slug-taken to the slug field error", async () => {
			saveProfileAggregate.mockResolvedValue({ ok: false, reason: "slug-taken" });

			const result = await saveProfileDraft({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
				draft: makeDraft(),
			});

			expect(result).toEqual({
				ok: false,
				fieldErrors: { slug: "Este slug já está em uso." },
			});
			expect(getProfileById).not.toHaveBeenCalled();
		});

		it("should map profile-not-found to the not found error", async () => {
			saveProfileAggregate.mockResolvedValue({ ok: false, reason: "profile-not-found" });

			const result = await saveProfileDraft({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
				draft: makeDraft(),
			});

			expect(result).toEqual({ ok: false, error: "Perfil não encontrado." });
		});

		it("should map slug-generation-failed to the generic slug error", async () => {
			saveProfileAggregate.mockResolvedValue({ ok: false, reason: "slug-generation-failed" });

			const result = await saveProfileDraft({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
				draft: makeDraft(),
			});

			expect(result).toEqual({ ok: false, error: "Não foi possível gerar um slug." });
		});

		it("should save, reload by profile id, revalidate and return the reloaded profile", async () => {
			const saved = makeProfile({ headline: "Saved" });
			getProfileById.mockResolvedValue(saved);

			const result = await saveProfileDraft({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
				draft: makeDraft({ slug: "bruce-wayne" }),
			});

			expect(saveProfileAggregate).toHaveBeenCalledWith({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
				draft: makeDraft({ slug: "bruce-wayne" }),
				normalizedSlug: "bruce-wayne",
			});
			expect(getProfileById).toHaveBeenCalledWith("profile-id");
			expect(revalidateSavedProfile).toHaveBeenCalledWith({
				isPublished: saved.isPublished,
				slug: saved.slug,
				oldSlug: "old-slug",
				slugChanged: true,
			});
			expect(result).toEqual({ ok: true, profile: saved });
		});

		it("should return not found when the reload misses", async () => {
			getProfileById.mockResolvedValue(null);

			const result = await saveProfileDraft({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
				draft: makeDraft(),
			});

			expect(result).toEqual({ ok: false, error: "Perfil não encontrado." });
			expect(revalidateSavedProfile).not.toHaveBeenCalled();
		});

		it("should forward expectedRevision to the repository", async () => {
			await saveProfileDraft({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
				draft: makeDraft({ slug: "bruce-wayne" }),
				expectedRevision: 4,
			});

			expect(saveProfileAggregate).toHaveBeenCalledWith(
				expect.objectContaining({
					userId: "user-id",
					expectedRevision: 4,
				}),
			);
		});

		it("should map revision-conflict to the current profile and conflict error", async () => {
			saveProfileAggregate.mockResolvedValue({ ok: false, reason: "revision-conflict" });
			const current = makeProfile({ revision: 7 });
			getProfileForUser.mockResolvedValue(current);

			const result = await saveProfileDraft({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
				draft: makeDraft(),
				expectedRevision: 4,
			});

			expect(result).toEqual({
				ok: false,
				conflict: { profile: current },
				error: "O perfil foi alterado em outra sessão.",
			});
			expect(getProfileForUser).toHaveBeenCalledWith("user-id");
			expect(getProfileById).not.toHaveBeenCalled();
			expect(revalidateSavedProfile).not.toHaveBeenCalled();
		});

		it("should return not found when the conflict reload misses", async () => {
			saveProfileAggregate.mockResolvedValue({ ok: false, reason: "revision-conflict" });
			getProfileForUser.mockResolvedValue(null);

			const result = await saveProfileDraft({
				userId: "user-id",
				email: "bruce@wayne.dev",
				name: "Bruce Wayne",
				draft: makeDraft(),
				expectedRevision: 4,
			});

			expect(result).toEqual({ ok: false, error: "Perfil não encontrado." });
		});

		it.each([-1, 1.5])(
			"should reject the invalid expectedRevision %s without writing",
			async (expectedRevision) => {
				const result = await saveProfileDraft({
					userId: "user-id",
					email: "bruce@wayne.dev",
					name: "Bruce Wayne",
					draft: makeDraft(),
					expectedRevision,
				});

				expect(result).toEqual({ ok: false, error: "Revisão inválida." });
				expect(saveProfileAggregate).not.toHaveBeenCalled();
			},
		);
	});

	describe("publishProfile", () => {
		it("should return not found without writing when the user has no profile", async () => {
			getProfileForUser.mockResolvedValue(null);

			const result = await publishProfile({ userId: "user-id" });

			expect(result).toEqual({ ok: false, error: "Perfil não encontrado." });
			expect(publishProfileById).not.toHaveBeenCalled();
		});

		it("should return field errors without writing when the profile is not publishable", async () => {
			getProfileForUser.mockResolvedValue(makeProfile({ fullName: null }));

			const result = await publishProfile({ userId: "user-id" });

			expect(result.ok).toBe(false);
			if (result.ok) return;
			expect(result.fieldErrors?.fullName).toBeTruthy();
			expect(publishProfileById).not.toHaveBeenCalled();
		});

		it("should map slug-taken to the slug field error", async () => {
			publishProfileById.mockResolvedValue({ ok: false, reason: "slug-taken" });

			const result = await publishProfile({ userId: "user-id" });

			expect(result).toEqual({
				ok: false,
				fieldErrors: { slug: "Este slug já está em uso." },
			});
			expect(revalidatePublishChange).not.toHaveBeenCalled();
		});

		it("should publish, revalidate, reload by user id and return the updated profile", async () => {
			const profile = makeProfile({ slug: "bruce-wayne" });
			const updated = makeProfile({ slug: "bruce-wayne", isPublished: true });
			getProfileForUser.mockResolvedValueOnce(profile).mockResolvedValueOnce(updated);

			const result = await publishProfile({ userId: "user-id" });

			expect(publishProfileById).toHaveBeenCalledWith("profile-id", "bruce-wayne");
			expect(revalidatePublishChange).toHaveBeenCalledWith({
				profileId: "profile-id",
				slug: "bruce-wayne",
			});
			expect(getProfileForUser).toHaveBeenCalledTimes(2);
			expect(result).toEqual({ ok: true, profile: updated });
		});

		it("should return not found when the reload misses", async () => {
			getProfileForUser.mockResolvedValueOnce(makeProfile()).mockResolvedValueOnce(null);

			const result = await publishProfile({ userId: "user-id" });

			expect(result).toEqual({ ok: false, error: "Perfil não encontrado." });
		});
	});

	describe("unpublishProfile", () => {
		it("should return not found without writing when the user has no profile", async () => {
			getProfileForUser.mockResolvedValue(null);

			const result = await unpublishProfile({ userId: "user-id" });

			expect(result).toEqual({ ok: false, error: "Perfil não encontrado." });
			expect(unpublishProfileById).not.toHaveBeenCalled();
		});

		it("should unpublish, revalidate with the old slug, reload and return the updated profile", async () => {
			const profile = makeProfile({ slug: "bruce-wayne", isPublished: true });
			const updated = makeProfile({ slug: "bruce-wayne", isPublished: false });
			getProfileForUser.mockResolvedValueOnce(profile).mockResolvedValueOnce(updated);

			const result = await unpublishProfile({ userId: "user-id" });

			expect(unpublishProfileById).toHaveBeenCalledWith("profile-id");
			expect(revalidatePublishChange).toHaveBeenCalledWith({
				profileId: "profile-id",
				slug: "bruce-wayne",
			});
			expect(getProfileForUser).toHaveBeenCalledTimes(2);
			expect(result).toEqual({ ok: true, profile: updated });
		});

		it("should return not found when the reload misses", async () => {
			getProfileForUser.mockResolvedValueOnce(makeProfile()).mockResolvedValueOnce(null);

			const result = await unpublishProfile({ userId: "user-id" });

			expect(result).toEqual({ ok: false, error: "Perfil não encontrado." });
		});
	});
});
