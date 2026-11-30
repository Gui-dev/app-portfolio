import { revalidatePath } from "next/cache";
import { listHistoricalSlugs } from "@/lib/db/queries";

export async function revalidateSavedProfile(params: {
	isPublished: boolean;
	slug: string | null;
	oldSlug: string | null;
	slugChanged: boolean;
}): Promise<void> {
	const { isPublished, slug, oldSlug, slugChanged } = params;
	if (!isPublished || !slug) return;

	revalidatePath(`/${slug}`);
	if (slugChanged && oldSlug) {
		revalidatePath(`/${oldSlug}`);
	}
	revalidatePath("/explore");
	if (slugChanged) {
		revalidatePath("/sitemap.xml");
	}
}

export async function revalidatePublishChange(params: {
	profileId: string;
	slug: string | null;
}): Promise<void> {
	const { profileId, slug } = params;
	if (slug) {
		revalidatePath(`/${slug}`);
	}

	const historicalSlugs = await listHistoricalSlugs(profileId);
	for (const historicalSlug of historicalSlugs) {
		revalidatePath(`/${historicalSlug}`);
	}

	revalidatePath("/explore");
	revalidatePath("/sitemap.xml");
}
