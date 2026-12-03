import { getPublicProfileBySlug } from "@/lib/db/queries";
import { env } from "@/lib/env";
import { createPlaywrightRenderer } from "@/lib/pdf";
import { createPdfRouteHandler } from "@/lib/pdf-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const renderer = createPlaywrightRenderer();

export const GET = createPdfRouteHandler({
	getProfileBySlug: getPublicProfileBySlug,
	appUrl: env.NEXT_PUBLIC_APP_URL,
	renderer,
});
