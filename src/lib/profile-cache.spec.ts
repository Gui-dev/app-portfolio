import { beforeEach, describe, expect, it, vi } from "vitest";

const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
const { listHistoricalSlugs } = vi.hoisted(() => ({ listHistoricalSlugs: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/db/queries", () => ({ listHistoricalSlugs }));

import { revalidatePublishChange, revalidateSavedProfile } from "./profile-cache";

function revalidatedPaths(): string[] {
	return revalidatePath.mock.calls.map((call) => call[0] as string);
}

describe("profile cache revalidation", () => {
	beforeEach(() => {
		revalidatePath.mockReset();
		listHistoricalSlugs.mockReset();
		listHistoricalSlugs.mockResolvedValue([]);
	});

	describe("revalidateSavedProfile", () => {
		it("should revalidate the current slug, the old slug, explore and the sitemap when a published profile changes slug", async () => {
			await revalidateSavedProfile({
				isPublished: true,
				slug: "new-slug",
				oldSlug: "old-slug",
				slugChanged: true,
			});

			expect(revalidatedPaths()).toEqual(["/new-slug", "/old-slug", "/explore", "/sitemap.xml"]);
		});

		it("should revalidate only the current slug and explore when a published profile keeps its slug", async () => {
			await revalidateSavedProfile({
				isPublished: true,
				slug: "bruce-wayne",
				oldSlug: "bruce-wayne",
				slugChanged: false,
			});

			expect(revalidatedPaths()).toEqual(["/bruce-wayne", "/explore"]);
		});

		it("should not revalidate anything for an unpublished profile", async () => {
			await revalidateSavedProfile({
				isPublished: false,
				slug: "draft-slug",
				oldSlug: "old-slug",
				slugChanged: true,
			});

			expect(revalidatePath).not.toHaveBeenCalled();
		});

		it("should not revalidate anything when a published profile has no slug", async () => {
			await revalidateSavedProfile({
				isPublished: true,
				slug: null,
				oldSlug: "old-slug",
				slugChanged: true,
			});

			expect(revalidatePath).not.toHaveBeenCalled();
		});
	});

	describe("revalidatePublishChange", () => {
		it("should revalidate the current slug, every historical slug, explore and the sitemap", async () => {
			listHistoricalSlugs.mockResolvedValue(["first-slug", "second-slug"]);

			await revalidatePublishChange({ profileId: "profile-id", slug: "current-slug" });

			expect(listHistoricalSlugs).toHaveBeenCalledWith("profile-id");
			expect(revalidatedPaths()).toEqual([
				"/current-slug",
				"/first-slug",
				"/second-slug",
				"/explore",
				"/sitemap.xml",
			]);
		});

		it("should skip the current slug when the profile has no slug", async () => {
			listHistoricalSlugs.mockResolvedValue(["first-slug"]);

			await revalidatePublishChange({ profileId: "profile-id", slug: null });

			expect(revalidatedPaths()).toEqual(["/first-slug", "/explore", "/sitemap.xml"]);
		});

		it("should revalidate only explore and the sitemap when there are no historical slugs", async () => {
			await revalidatePublishChange({ profileId: "profile-id", slug: null });

			expect(revalidatedPaths()).toEqual(["/explore", "/sitemap.xml"]);
		});
	});
});
