import { deleteAccountSchema } from "@/lib/validation/auth";

export type DeleteAccountResult =
	| { ok: true }
	| {
			ok: false;
			error: "UNAUTHORIZED" | "INVALID_CONFIRMATION" | "SESSION_EXPIRED" | "DELETE_FAILED";
	  };

export interface DeleteAccountDeps {
	getHeaders: () => Promise<Headers>;
	getSession: (headers: Headers) => Promise<{ user: { id: string } } | null>;
	deleteUser: (headers: Headers) => Promise<unknown>;
	getProfileForUser: (userId: string) => Promise<{ id: string; slug: string | null } | null>;
	listHistoricalSlugs: (profileId: string) => Promise<string[]>;
	revalidatePath: (path: string) => void;
}

function errorCode(error: unknown): string | null {
	if (!error || typeof error !== "object") return null;

	const body = (error as { body?: unknown }).body;
	if (body && typeof body === "object" && "code" in body) {
		const code = (body as { code?: unknown }).code;
		if (typeof code === "string") return code;
	}

	const code = (error as { code?: unknown }).code;
	return typeof code === "string" ? code : null;
}

export function createDeleteAccountAction(deps: DeleteAccountDeps) {
	return async function deleteAccount(input: { slug: string }): Promise<DeleteAccountResult> {
		const requestHeaders = await deps.getHeaders();

		const session = await deps.getSession(requestHeaders);
		if (!session?.user) {
			return { ok: false, error: "UNAUTHORIZED" };
		}

		const parsed = deleteAccountSchema.safeParse(input);
		if (!parsed.success) {
			return { ok: false, error: "INVALID_CONFIRMATION" };
		}

		const profile = await deps.getProfileForUser(session.user.id);
		if (!profile?.slug || parsed.data.slug !== profile.slug) {
			return { ok: false, error: "INVALID_CONFIRMATION" };
		}

		const historicalSlugs = await deps.listHistoricalSlugs(profile.id);

		try {
			await deps.deleteUser(requestHeaders);
		} catch (error) {
			const code = errorCode(error);
			if (code === "SESSION_EXPIRED" || code === "SESSION_NOT_FRESH") {
				return { ok: false, error: "SESSION_EXPIRED" };
			}
			return { ok: false, error: "DELETE_FAILED" };
		}

		deps.revalidatePath(`/${profile.slug}`);
		for (const slug of historicalSlugs) {
			deps.revalidatePath(`/${slug}`);
		}
		deps.revalidatePath("/explore");
		deps.revalidatePath("/sitemap.xml");

		return { ok: true };
	};
}
