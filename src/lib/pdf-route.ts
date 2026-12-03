import type { ProfileWithRelations } from "@/lib/db/schema";
import { normalizeSlug } from "@/lib/slug";
import { type PdfRenderer, renderProfilePdfResponse } from "./pdf";

export interface PdfRouteDeps {
	getProfileBySlug: (slug: string) => Promise<Pick<ProfileWithRelations, "slug"> | null>;
	appUrl: string;
	renderer: PdfRenderer;
}

function notFound(): Response {
	return new Response(null, { status: 404 });
}

export function createPdfRouteHandler(deps: PdfRouteDeps) {
	return async function handlePdfRequest(
		_request: Request,
		{ params }: { params: Promise<{ slug: string }> },
	): Promise<Response> {
		const { slug: rawSlug } = await params;
		const slug = normalizeSlug(rawSlug);
		if (!slug) return notFound();

		const profile = await deps.getProfileBySlug(slug);
		if (!profile) return notFound();

		const currentSlug = profile.slug ?? slug;
		const baseUrl = deps.appUrl.replace(/\/+$/, "");
		const printUrl = `${baseUrl}/${currentSlug}/print`;

		return renderProfilePdfResponse(deps.renderer, printUrl, currentSlug);
	};
}
