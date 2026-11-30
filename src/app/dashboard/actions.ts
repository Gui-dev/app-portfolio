"use server";

import { asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { profileToDraft } from "@/lib/db/mappers";
import {
	ensureProfileAggregate,
	publishProfileById,
	saveProfileAggregate,
	unpublishProfileById,
} from "@/lib/db/profile-repository";
import { getProfileForUser } from "@/lib/db/queries";
import { type ProfileWithRelations, profiles, slugHistory } from "@/lib/db/schema";
import { normalizeSlug, validateSlug } from "@/lib/slug";
import {
	type ProfileDraft,
	ProfileDraftSchema,
	publishableProfileSchema,
} from "@/lib/validation/profile";

export type ActionFieldErrors = Partial<Record<string, string>>;

export type SaveProfileDraftResult =
	| { ok: true; profile: ProfileWithRelations }
	| { ok: false; fieldErrors?: ActionFieldErrors; error?: string };

export type PublishProfileResult =
	| { ok: true; profile: ProfileWithRelations }
	| { ok: false; fieldErrors?: ActionFieldErrors; error?: string };

async function requireSessionUser() {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session?.user) {
		throw new Error("Unauthorized");
	}
	return session.user;
}

function zodFieldErrors(error: {
	issues: Array<{ path: PropertyKey[]; message: string }>;
}): ActionFieldErrors {
	const fieldErrors: ActionFieldErrors = {};
	for (const issue of error.issues) {
		const key = issue.path[0];
		if (typeof key === "string" && !fieldErrors[key]) {
			fieldErrors[key] = issue.message;
		}
	}
	return fieldErrors;
}

async function loadProfileByUserId(userId: string): Promise<ProfileWithRelations | null> {
	return getProfileForUser(userId);
}

async function revalidateHistoricalSlugs(profileId: string): Promise<void> {
	const rows = await db
		.select({ slug: slugHistory.slug })
		.from(slugHistory)
		.where(eq(slugHistory.profileId, profileId));
	for (const row of rows) {
		revalidatePath(`/${row.slug}`);
	}
}

export async function ensureProfileForUser(
	userId: string,
	email: string,
	name?: string | null,
): Promise<ProfileWithRelations> {
	const sessionUser = await requireSessionUser();
	if (sessionUser.id !== userId) {
		throw new Error("Unauthorized");
	}

	const existing = await loadProfileByUserId(userId);
	if (existing) return existing;

	return ensureProfileAggregate({ userId, email, name });
}

export async function saveProfileDraft(input: ProfileDraft): Promise<SaveProfileDraftResult> {
	const user = await requireSessionUser();
	const parsed = ProfileDraftSchema.safeParse(input);
	if (!parsed.success) {
		return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
	}
	const draft = parsed.data;
	const normalizedSlug = draft.slug ? normalizeSlug(draft.slug) : "";

	if (normalizedSlug) {
		const slugValidation = validateSlug(normalizedSlug);
		if (!slugValidation.ok) {
			return { ok: false, fieldErrors: { slug: "Escolha um slug válido." } };
		}
	}

	const result = await saveProfileAggregate({
		userId: user.id,
		email: user.email,
		name: user.name,
		draft,
		normalizedSlug,
	});

	if (!result.ok) {
		if (result.reason === "slug-taken") {
			return { ok: false, fieldErrors: { slug: "Este slug já está em uso." } };
		}
		if (result.reason === "profile-not-found") {
			return { ok: false, error: "Perfil não encontrado." };
		}
		return { ok: false, error: "Não foi possível gerar um slug." };
	}

	const saved = await db.query.profiles.findFirst({
		where: eq(profiles.id, result.profileId),
		with: {
			experiences: { orderBy: (e) => [asc(e.sortOrder)] },
			projects: { orderBy: (p) => [asc(p.sortOrder)] },
			skills: { orderBy: (s) => [asc(s.sortOrder)] },
		},
	});
	if (!saved) return { ok: false, error: "Perfil não encontrado." };

	if (saved.isPublished && saved.slug) {
		revalidatePath(`/${saved.slug}`);
		if (result.slugChanged && result.oldSlug) {
			revalidatePath(`/${result.oldSlug}`);
		}
		revalidatePath("/explore");
		if (result.slugChanged) {
			revalidatePath("/sitemap.xml");
		}
	}

	return { ok: true, profile: saved };
}

export async function publishProfile(): Promise<PublishProfileResult> {
	const user = await requireSessionUser();
	const profile = await loadProfileByUserId(user.id);
	if (!profile) {
		return { ok: false, error: "Perfil não encontrado." };
	}
	const draft = profileToDraft(profile);
	const parsed = publishableProfileSchema.safeParse(draft);
	if (!parsed.success) {
		return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
	}

	const slug = normalizeSlug(parsed.data.slug);
	const publishResult = await publishProfileById(profile.id, slug);
	if (!publishResult.ok) {
		return { ok: false, fieldErrors: { slug: "Este slug já está em uso." } };
	}

	revalidatePath(`/${slug}`);
	await revalidateHistoricalSlugs(profile.id);
	revalidatePath("/explore");
	revalidatePath("/sitemap.xml");

	const updated = await loadProfileByUserId(user.id);
	if (!updated) return { ok: false, error: "Perfil não encontrado." };
	return { ok: true, profile: updated };
}

export async function unpublishProfile(): Promise<PublishProfileResult> {
	const user = await requireSessionUser();
	const profile = await loadProfileByUserId(user.id);
	if (!profile) return { ok: false, error: "Perfil não encontrado." };
	const slug = profile.slug;

	await unpublishProfileById(profile.id);

	if (slug) {
		revalidatePath(`/${slug}`);
	}
	await revalidateHistoricalSlugs(profile.id);
	revalidatePath("/explore");
	revalidatePath("/sitemap.xml");

	const updated = await loadProfileByUserId(user.id);
	if (!updated) return { ok: false, error: "Perfil não encontrado." };
	return { ok: true, profile: updated };
}
