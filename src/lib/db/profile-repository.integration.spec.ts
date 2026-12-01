import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { experiences, profiles, projects, skills, slugHistory, user } from "@/lib/db/schema";
import { resetDatabase } from "@/lib/db/test-helpers";
import type { ProfileDraft } from "@/lib/validation/profile";
import {
	ensureProfileAggregate,
	publishProfileById,
	saveProfileAggregate,
	unpublishProfileById,
} from "./profile-repository";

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
	return row;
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

describe("profile repository", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("should create exactly one profile with empty relations and be idempotent", async () => {
		const u = await seedUser({ email: "lucas.almeida@example.com", name: "Lucas Almeida" });

		const first = await ensureProfileAggregate({ userId: u.id, email: u.email, name: u.name });
		const second = await ensureProfileAggregate({ userId: u.id, email: u.email, name: u.name });

		expect(second.id).toBe(first.id);
		expect(first.slug).toBe("lucas-almeida");
		expect(first.experiences).toEqual([]);
		expect(first.projects).toEqual([]);
		expect(first.skills).toEqual([]);

		const rows = await db.select().from(profiles).where(eq(profiles.userId, u.id));
		expect(rows).toHaveLength(1);
	});

	it("should create a profile on first save with scalars and ordered children", async () => {
		const u = await seedUser();

		const result = await saveProfileAggregate({
			userId: u.id,
			email: u.email,
			name: u.name,
			normalizedSlug: "bruce-wayne",
			draft: makeDraft({
				experiences: [
					{
						kind: "formal",
						role: "CEO",
						company: "Wayne Enterprises",
						period: "2010 - Now",
						description: "Running things.",
						sortOrder: 1,
					},
					{
						kind: "freelance",
						role: "Consultant",
						company: "Self",
						period: "2008 - 2010",
						description: "Consulting.",
						sortOrder: 0,
					},
				],
				projects: [
					{
						name: "Batmobile",
						description: "A car.",
						repoUrl: "https://github.com/bruce/batmobile",
						demoUrl: "",
						tags: ["car"],
						sortOrder: 1,
					},
					{
						name: "Batwing",
						description: "A plane.",
						repoUrl: "",
						demoUrl: "https://batwing.dev",
						tags: ["plane"],
						sortOrder: 0,
					},
				],
				skills: ["TypeScript", "React"],
			}),
		});

		expect(result).toEqual({
			ok: true,
			profileId: expect.any(String),
			oldSlug: "bruce-wayne",
			slugChanged: false,
		});
		if (!result.ok) return;

		const profileRows = await db.select().from(profiles).where(eq(profiles.id, result.profileId));
		expect(profileRows).toHaveLength(1);
		expect(profileRows[0]).toMatchObject({
			userId: u.id,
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
			isPublished: false,
		});

		const experienceRows = await db
			.select()
			.from(experiences)
			.where(eq(experiences.profileId, result.profileId))
			.orderBy(experiences.sortOrder);
		expect(experienceRows.map((row) => [row.role, row.sortOrder])).toEqual([
			["Consultant", 0],
			["CEO", 1],
		]);

		const projectRows = await db
			.select()
			.from(projects)
			.where(eq(projects.profileId, result.profileId))
			.orderBy(projects.sortOrder);
		expect(projectRows.map((row) => [row.name, row.sortOrder, row.repoUrl, row.demoUrl])).toEqual([
			["Batwing", 0, null, "https://batwing.dev"],
			["Batmobile", 1, "https://github.com/bruce/batmobile", null],
		]);

		const skillRows = await db
			.select()
			.from(skills)
			.where(eq(skills.profileId, result.profileId))
			.orderBy(skills.sortOrder);
		expect(skillRows.map((row) => [row.name, row.sortOrder])).toEqual([
			["TypeScript", 0],
			["React", 1],
		]);
	});

	it("should record the previous slug when the slug changes", async () => {
		const u = await seedUser();
		const params = {
			userId: u.id,
			email: u.email,
			name: u.name,
		};

		const first = await saveProfileAggregate({
			...params,
			normalizedSlug: "old-slug",
			draft: makeDraft({ slug: "old-slug" }),
		});
		expect(first.ok).toBe(true);
		if (!first.ok) return;

		const second = await saveProfileAggregate({
			...params,
			normalizedSlug: "new-slug",
			draft: makeDraft({ slug: "new-slug" }),
		});
		expect(second).toEqual({
			ok: true,
			profileId: first.profileId,
			oldSlug: "old-slug",
			slugChanged: true,
		});

		const history = await db.select().from(slugHistory);
		expect(history.map((row) => row.slug)).toEqual(["old-slug"]);
	});

	it("should return slug-taken when another profile owns the slug", async () => {
		const owner = await seedUser({ id: "owner", email: "owner@example.com" });
		await db.insert(profiles).values({
			userId: owner.id,
			slug: "taken-slug",
			fullName: "Owner",
			contactEmail: owner.email,
		});
		const other = await seedUser({ id: "other", email: "other@example.com" });

		const result = await saveProfileAggregate({
			userId: other.id,
			email: other.email,
			name: other.name,
			normalizedSlug: "taken-slug",
			draft: makeDraft({ slug: "taken-slug" }),
		});

		expect(result).toEqual({ ok: false, reason: "slug-taken" });
		const rows = await db.select().from(profiles).where(eq(profiles.userId, other.id));
		expect(rows).toHaveLength(0);
	});

	describe("optimistic concurrency", () => {
		const baseParams = (u: { id: string; email: string; name: string | null }) => ({
			userId: u.id,
			email: u.email,
			name: u.name,
		});

		async function revisionOf(profileId: string): Promise<number | undefined> {
			const row = await db.query.profiles.findFirst({
				where: eq(profiles.id, profileId),
			});
			return row?.revision;
		}

		it("should start at revision 1 and increment on every save", async () => {
			const u = await seedUser();
			const params = baseParams(u);

			const first = await saveProfileAggregate({
				...params,
				normalizedSlug: "bruce-wayne",
				draft: makeDraft({ slug: "bruce-wayne" }),
			});
			expect(first.ok).toBe(true);
			if (!first.ok) return;
			expect(await revisionOf(first.profileId)).toBe(1);

			const second = await saveProfileAggregate({
				...params,
				normalizedSlug: "bruce-wayne",
				draft: makeDraft({ slug: "bruce-wayne", headline: "Second" }),
			});
			expect(second.ok).toBe(true);
			expect(await revisionOf(first.profileId)).toBe(2);
		});

		it("should accept a save whose expectedRevision matches", async () => {
			const u = await seedUser();
			const params = baseParams(u);

			const first = await saveProfileAggregate({
				...params,
				normalizedSlug: "bruce-wayne",
				draft: makeDraft({ slug: "bruce-wayne" }),
			});
			expect(first.ok).toBe(true);
			if (!first.ok) return;

			const second = await saveProfileAggregate({
				...params,
				normalizedSlug: "bruce-wayne",
				expectedRevision: 1,
				draft: makeDraft({ slug: "bruce-wayne", headline: "Reviewed" }),
			});
			expect(second).toEqual({
				ok: true,
				profileId: first.profileId,
				oldSlug: "bruce-wayne",
				slugChanged: false,
			});

			const row = await db.query.profiles.findFirst({
				where: eq(profiles.id, first.profileId),
			});
			expect(row?.revision).toBe(2);
			expect(row?.headline).toBe("Reviewed");
		});

		it("should reject a stale expectedRevision without writing anything", async () => {
			const u = await seedUser();
			const params = baseParams(u);

			const first = await saveProfileAggregate({
				...params,
				normalizedSlug: "bruce-wayne",
				draft: makeDraft({
					slug: "bruce-wayne",
					experiences: [
						{
							kind: "formal",
							role: "CEO",
							company: "Wayne Enterprises",
							period: "2010 - Now",
							description: "Running things.",
							sortOrder: 0,
						},
					],
				}),
			});
			expect(first.ok).toBe(true);
			if (!first.ok) return;

			const second = await saveProfileAggregate({
				...params,
				normalizedSlug: "bruce-wayne",
				draft: makeDraft({
					slug: "bruce-wayne",
					headline: "Second",
					experiences: [
						{
							kind: "formal",
							role: "CEO",
							company: "Wayne Enterprises",
							period: "2010 - Now",
							description: "Running things.",
							sortOrder: 0,
						},
					],
				}),
			});
			expect(second.ok).toBe(true);
			expect(await revisionOf(first.profileId)).toBe(2);

			const stale = await saveProfileAggregate({
				...params,
				normalizedSlug: "stale-slug",
				expectedRevision: 1,
				draft: makeDraft({
					slug: "stale-slug",
					headline: "Stale",
					experiences: [],
					skills: ["Rust"],
				}),
			});

			expect(stale).toEqual({ ok: false, reason: "revision-conflict" });

			const row = await db.query.profiles.findFirst({
				where: eq(profiles.id, first.profileId),
			});
			expect(row?.revision).toBe(2);
			expect(row?.headline).toBe("Second");
			expect(row?.slug).toBe("bruce-wayne");

			const experienceRows = await db
				.select()
				.from(experiences)
				.where(eq(experiences.profileId, first.profileId));
			expect(experienceRows.map((experience) => experience.role)).toEqual(["CEO"]);

			const skillRows = await db.select().from(skills).where(eq(skills.profileId, first.profileId));
			expect(skillRows).toEqual([]);

			const history = await db.select().from(slugHistory);
			expect(history).toEqual([]);
		});

		it("should let exactly one of two concurrent saves with the same expectedRevision win", async () => {
			const u = await seedUser();
			const params = baseParams(u);

			const first = await saveProfileAggregate({
				...params,
				normalizedSlug: "bruce-wayne",
				draft: makeDraft({ slug: "bruce-wayne" }),
			});
			expect(first.ok).toBe(true);
			if (!first.ok) return;

			const [a, b] = await Promise.all([
				saveProfileAggregate({
					...params,
					normalizedSlug: "bruce-wayne",
					expectedRevision: 1,
					draft: makeDraft({ slug: "bruce-wayne", headline: "Headline A" }),
				}),
				saveProfileAggregate({
					...params,
					normalizedSlug: "bruce-wayne",
					expectedRevision: 1,
					draft: makeDraft({ slug: "bruce-wayne", headline: "Headline B" }),
				}),
			]);

			const results = [a, b];
			expect(results.filter((result) => result.ok)).toHaveLength(1);
			expect(results.filter((result) => !result.ok)).toEqual([
				{ ok: false, reason: "revision-conflict" },
			]);

			const row = await db.query.profiles.findFirst({
				where: eq(profiles.id, first.profileId),
			});
			expect(row?.revision).toBe(2);
			expect(["Headline A", "Headline B"]).toContain(row?.headline);
		});
	});

	it("should publish and unpublish a profile by id", async () => {
		const u = await seedUser();
		const saved = await saveProfileAggregate({
			userId: u.id,
			email: u.email,
			name: u.name,
			normalizedSlug: "bruce-wayne",
			draft: makeDraft({ slug: "bruce-wayne" }),
		});
		expect(saved.ok).toBe(true);
		if (!saved.ok) return;

		await publishProfileById(saved.profileId, "bruce-wayne");

		const published = await db.query.profiles.findFirst({
			where: eq(profiles.id, saved.profileId),
		});
		expect(published?.isPublished).toBe(true);
		expect(published?.publishedAt).toBeInstanceOf(Date);
		expect(published?.slug).toBe("bruce-wayne");

		await unpublishProfileById(saved.profileId);

		const unpublished = await db.query.profiles.findFirst({
			where: eq(profiles.id, saved.profileId),
		});
		expect(unpublished?.isPublished).toBe(false);
		expect(unpublished?.publishedAt).toBeNull();
	});
});
