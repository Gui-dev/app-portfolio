"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import {
	ensureProfile as ensureProfileUseCase,
	type PublishProfileResult,
	publishProfile as publishProfileUseCase,
	type SaveProfileDraftResult,
	saveProfileDraft as saveProfileDraftUseCase,
	unpublishProfile as unpublishProfileUseCase,
} from "@/lib/profile-service";
import type { ProfileDraft } from "@/lib/validation/profile";

export type {
	ActionFieldErrors,
	PublishProfileResult,
	SaveProfileDraftResult,
} from "@/lib/profile-service";

async function requireSessionUser() {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session?.user) {
		throw new Error("Unauthorized");
	}
	return session.user;
}

export async function ensureProfileForUser(
	userId: string,
	email: string,
	name?: string | null,
): Promise<Awaited<ReturnType<typeof ensureProfileUseCase>>> {
	const sessionUser = await requireSessionUser();
	if (sessionUser.id !== userId) {
		throw new Error("Unauthorized");
	}

	return ensureProfileUseCase({ userId, email, name });
}

export async function saveProfileDraft(
	input: ProfileDraft,
	expectedRevision?: number,
): Promise<SaveProfileDraftResult> {
	const user = await requireSessionUser();
	return saveProfileDraftUseCase({
		userId: user.id,
		email: user.email,
		name: user.name,
		draft: input,
		expectedRevision,
	});
}

export async function publishProfile(): Promise<PublishProfileResult> {
	const user = await requireSessionUser();
	return publishProfileUseCase({ userId: user.id });
}

export async function unpublishProfile(): Promise<PublishProfileResult> {
	const user = await requireSessionUser();
	return unpublishProfileUseCase({ userId: user.id });
}
