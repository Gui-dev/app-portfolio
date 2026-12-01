import { profileToDraft } from "@/lib/db/mappers";
import {
	ensureProfileAggregate,
	publishProfileById,
	saveProfileAggregate,
	unpublishProfileById,
} from "@/lib/db/profile-repository";
import { getProfileById, getProfileForUser } from "@/lib/db/queries";
import type { ProfileWithRelations } from "@/lib/db/schema";
import { revalidatePublishChange, revalidateSavedProfile } from "@/lib/profile-cache";
import { normalizeSlug, validateSlug } from "@/lib/slug";
import {
	type ProfileDraft,
	ProfileDraftSchema,
	publishableProfileSchema,
} from "@/lib/validation/profile";

export type ActionFieldErrors = Partial<Record<string, string>>;

export type SaveProfileDraftResult =
	| { ok: true; profile: ProfileWithRelations }
	| {
			ok: false;
			fieldErrors?: ActionFieldErrors;
			error?: string;
			conflict?: { profile: ProfileWithRelations };
	  };

export type PublishProfileResult =
	| { ok: true; profile: ProfileWithRelations }
	| { ok: false; fieldErrors?: ActionFieldErrors; error?: string };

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

export async function ensureProfile(params: {
	userId: string;
	email: string;
	name?: string | null;
}): Promise<ProfileWithRelations> {
	const { userId, email, name } = params;

	const existing = await getProfileForUser(userId);
	if (existing) return existing;

	return ensureProfileAggregate({ userId, email, name });
}

export async function saveProfileDraft(params: {
	userId: string;
	email: string;
	name?: string | null;
	draft: ProfileDraft;
	expectedRevision?: number;
}): Promise<SaveProfileDraftResult> {
	const { userId, email, name, draft: input, expectedRevision } = params;

	if (
		expectedRevision !== undefined &&
		(!Number.isInteger(expectedRevision) || expectedRevision < 0)
	) {
		return { ok: false, error: "Revisão inválida." };
	}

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
		userId,
		email,
		name,
		draft,
		normalizedSlug,
		expectedRevision,
	});

	if (!result.ok) {
		if (result.reason === "revision-conflict") {
			const current = await getProfileForUser(userId);
			if (!current) return { ok: false, error: "Perfil não encontrado." };
			return {
				ok: false,
				conflict: { profile: current },
				error: "O perfil foi alterado em outra sessão.",
			};
		}
		if (result.reason === "slug-taken") {
			return { ok: false, fieldErrors: { slug: "Este slug já está em uso." } };
		}
		if (result.reason === "profile-not-found") {
			return { ok: false, error: "Perfil não encontrado." };
		}
		return { ok: false, error: "Não foi possível gerar um slug." };
	}

	const saved = await getProfileById(result.profileId);
	if (!saved) return { ok: false, error: "Perfil não encontrado." };

	await revalidateSavedProfile({
		isPublished: saved.isPublished,
		slug: saved.slug,
		oldSlug: result.oldSlug,
		slugChanged: result.slugChanged,
	});

	return { ok: true, profile: saved };
}

export async function publishProfile(params: { userId: string }): Promise<PublishProfileResult> {
	const { userId } = params;

	const profile = await getProfileForUser(userId);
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

	await revalidatePublishChange({ profileId: profile.id, slug });

	const updated = await getProfileForUser(userId);
	if (!updated) return { ok: false, error: "Perfil não encontrado." };
	return { ok: true, profile: updated };
}

export async function unpublishProfile(params: { userId: string }): Promise<PublishProfileResult> {
	const { userId } = params;

	const profile = await getProfileForUser(userId);
	if (!profile) return { ok: false, error: "Perfil não encontrado." };
	const slug = profile.slug;

	await unpublishProfileById(profile.id);

	await revalidatePublishChange({ profileId: profile.id, slug });

	const updated = await getProfileForUser(userId);
	if (!updated) return { ok: false, error: "Perfil não encontrado." };
	return { ok: true, profile: updated };
}
