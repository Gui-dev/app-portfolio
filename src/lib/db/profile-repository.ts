import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { isSlugAvailable } from "@/lib/db/queries";
import {
	experiences,
	type ProfileWithRelations,
	profiles,
	projects,
	skills,
	slugHistory,
} from "@/lib/db/schema";
import { normalizeSlug, validateSlug } from "@/lib/slug";
import type { ProfileDraft } from "@/lib/validation/profile";

function isUniqueViolation(error: unknown): boolean {
	// Drizzle wraps driver errors in DrizzleQueryError and keeps the SQLSTATE on
	// `cause`, so walk the chain instead of reading only the top-level code.
	let current: unknown = error;
	for (let depth = 0; depth < 5; depth += 1) {
		if (!current || typeof current !== "object") return false;
		if ((current as { code?: unknown }).code === "23505") return true;
		current = (current as { cause?: unknown }).cause;
	}
	return false;
}

async function nextAvailableSlug(base: string, forProfileId?: string): Promise<string | null> {
	const normalized = normalizeSlug(base);
	if (!normalized) return null;
	let candidate = normalized;
	if ((await isSlugAvailable(candidate, { forProfileId })) && validateSlug(candidate).ok) {
		return candidate;
	}
	for (let i = 2; i < 200; i += 1) {
		const suffix = `-${i}`;
		const trimmed = normalized.slice(0, Math.max(3, 30 - suffix.length)).replace(/-+$/g, "");
		candidate = `${trimmed}${suffix}`;
		const validation = validateSlug(candidate);
		if (!validation.ok) continue;
		if (await isSlugAvailable(candidate, { forProfileId })) return candidate;
	}
	return null;
}

export async function ensureProfileAggregate(params: {
	userId: string;
	email: string;
	name?: string | null;
}): Promise<ProfileWithRelations> {
	const { userId, email, name } = params;
	const localPart = email.split("@")[0] ?? "user";
	const base = normalizeSlug(localPart) || "user";

	for (let attempt = 0; attempt < 5; attempt += 1) {
		try {
			const created = await db.transaction(async (tx) => {
				// Serialize concurrent creation for the same user; the second caller
				// waits, then observes the profile created by the first.
				await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`profile:${userId}`}))`);

				const current = await tx.query.profiles.findFirst({
					where: eq(profiles.userId, userId),
					with: {
						experiences: { orderBy: (e) => [asc(e.sortOrder)] },
						projects: { orderBy: (p) => [asc(p.sortOrder)] },
						skills: { orderBy: (s) => [asc(s.sortOrder)] },
					},
				});
				if (current) return current;

				const slug = await nextAvailableSlug(base, undefined);
				if (!slug) {
					throw new Error("Unable to allocate slug");
				}

				const [row] = await tx
					.insert(profiles)
					.values({
						userId,
						slug,
						fullName: name?.trim() || null,
						contactEmail: email,
						isPublished: false,
					})
					.returning();

				if (!row) {
					throw new Error("Profile creation failed");
				}

				return { ...row, experiences: [], projects: [], skills: [] };
			});
			return created;
		} catch (error) {
			// A different user may claim the same slug between the availability
			// check and the insert. Retry with the next available suffix.
			if (!isUniqueViolation(error)) throw error;
		}
	}

	throw new Error("Profile creation failed");
}

export type SaveProfileAggregateResult =
	| { ok: true; profileId: string; oldSlug: string | null; slugChanged: boolean }
	| {
			ok: false;
			reason: "slug-taken" | "slug-generation-failed" | "profile-not-found" | "revision-conflict";
	  };

export async function saveProfileAggregate(params: {
	userId: string;
	email: string;
	name?: string | null;
	draft: ProfileDraft;
	normalizedSlug: string;
	expectedRevision?: number;
}): Promise<SaveProfileAggregateResult> {
	const { userId, email, name, draft, normalizedSlug, expectedRevision } = params;

	let result: SaveProfileAggregateResult;
	try {
		result = await db.transaction(async (tx) => {
			const [lockedProfile] = await tx
				.select()
				.from(profiles)
				.where(eq(profiles.userId, userId))
				.for("update");
			let profile = lockedProfile ?? null;

			if (profile && expectedRevision !== undefined && profile.revision !== expectedRevision) {
				return { ok: false, reason: "revision-conflict" } as const;
			}

			if (!profile) {
				const base = normalizedSlug || normalizeSlug(email.split("@")[0] ?? "user") || "user";
				if (normalizedSlug) {
					const available = await isSlugAvailable(normalizedSlug);
					if (!available) {
						return { ok: false, reason: "slug-taken" } as const;
					}
				}
				const allocated = normalizedSlug || (await nextAvailableSlug(base));
				if (!allocated) {
					return { ok: false, reason: "slug-generation-failed" } as const;
				}
				const [created] = await tx
					.insert(profiles)
					.values({
						userId,
						slug: allocated,
						fullName: draft.fullName || name || null,
						headline: draft.headline || null,
						bio: draft.bio || null,
						location: draft.location || null,
						contactEmail: draft.contactEmail,
						githubUrl: draft.githubUrl || null,
						linkedinUrl: draft.linkedinUrl || null,
						monogramStyle: draft.monogramStyle,
						template: draft.template,
						colorMode: draft.colorMode,
					})
					.returning();
				profile = created;
			}

			if (!profile) return { ok: false, reason: "profile-not-found" } as const;

			const oldSlug = profile.slug;
			let nextSlug = oldSlug;

			if (normalizedSlug && normalizedSlug !== oldSlug) {
				const available = await isSlugAvailable(normalizedSlug, { forProfileId: profile.id });
				if (!available) {
					return { ok: false, reason: "slug-taken" } as const;
				}
				await tx
					.delete(slugHistory)
					.where(and(eq(slugHistory.profileId, profile.id), eq(slugHistory.slug, normalizedSlug)));

				if (oldSlug) {
					await tx.delete(slugHistory).where(eq(slugHistory.slug, oldSlug));
					await tx.insert(slugHistory).values({ profileId: profile.id, slug: oldSlug });
				}
				nextSlug = normalizedSlug;
			}

			await tx
				.update(profiles)
				.set({
					slug: nextSlug,
					fullName: draft.fullName || null,
					headline: draft.headline || null,
					bio: draft.bio || null,
					location: draft.location || null,
					contactEmail: draft.contactEmail,
					githubUrl: draft.githubUrl || null,
					linkedinUrl: draft.linkedinUrl || null,
					monogramStyle: draft.monogramStyle,
					template: draft.template,
					colorMode: draft.colorMode,
					revision: sql`${profiles.revision} + 1`,
				})
				.where(eq(profiles.id, profile.id));

			await tx.delete(experiences).where(eq(experiences.profileId, profile.id));
			if (draft.experiences.length > 0) {
				await tx.insert(experiences).values(
					draft.experiences.map((e, index) => ({
						profileId: profile.id,
						kind: e.kind,
						role: e.role,
						company: e.company,
						period: e.period,
						description: e.description,
						sortOrder: e.sortOrder ?? index,
					})),
				);
			}

			await tx.delete(projects).where(eq(projects.profileId, profile.id));
			if (draft.projects.length > 0) {
				await tx.insert(projects).values(
					draft.projects.map((p, index) => ({
						profileId: profile.id,
						name: p.name,
						description: p.description,
						repoUrl: p.repoUrl || null,
						demoUrl: p.demoUrl || null,
						tags: p.tags,
						sortOrder: p.sortOrder ?? index,
					})),
				);
			}

			await tx.delete(skills).where(eq(skills.profileId, profile.id));
			if (draft.skills.length > 0) {
				await tx.insert(skills).values(
					draft.skills.map((name, index) => ({
						profileId: profile.id,
						name,
						sortOrder: index,
					})),
				);
			}

			return {
				ok: true as const,
				profileId: profile.id,
				oldSlug,
				slugChanged: nextSlug !== oldSlug,
			};
		});
	} catch (error) {
		if (isUniqueViolation(error)) {
			return { ok: false, reason: "slug-taken" };
		}
		throw error;
	}

	return result;
}

export type PublishProfileByIdResult = { ok: true } | { ok: false; reason: "slug-taken" };

export async function publishProfileById(
	profileId: string,
	slug: string,
): Promise<PublishProfileByIdResult> {
	try {
		await db
			.update(profiles)
			.set({
				isPublished: true,
				publishedAt: new Date(),
				slug,
			})
			.where(eq(profiles.id, profileId));
	} catch (error) {
		if (isUniqueViolation(error)) {
			return { ok: false, reason: "slug-taken" };
		}
		throw error;
	}

	return { ok: true };
}

export async function unpublishProfileById(profileId: string): Promise<void> {
	await db
		.update(profiles)
		.set({ isPublished: false, publishedAt: null })
		.where(eq(profiles.id, profileId));
}
