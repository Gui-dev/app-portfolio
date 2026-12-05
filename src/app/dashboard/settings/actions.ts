"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getProfileForUser, listHistoricalSlugs } from "@/lib/db/queries";
import { createDeleteAccountAction, type DeleteAccountResult } from "@/lib/delete-account";

export type { DeleteAccountResult };

const deleteAccountAction = createDeleteAccountAction({
	getHeaders: () => headers(),
	getSession: (requestHeaders) => auth.api.getSession({ headers: requestHeaders }),
	deleteUser: (requestHeaders) => auth.api.deleteUser({ headers: requestHeaders, body: {} }),
	getProfileForUser,
	listHistoricalSlugs,
	revalidatePath,
});

export async function deleteAccount(input: { slug: string }): Promise<DeleteAccountResult> {
	return deleteAccountAction(input);
}
