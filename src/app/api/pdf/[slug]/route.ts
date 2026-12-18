import { getPublicProfileBySlug } from "@/lib/db/queries";
import { env } from "@/lib/env";
import { createPdfRenderer } from "@/lib/pdf";
import { createPdfRouteHandler } from "@/lib/pdf-route";
import { createInMemoryRateLimiter } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const renderer = createPdfRenderer();

// In-memory, per-instance budget: replicas do not share counters and a restart
// resets them. The app must sit behind a proxy that overwrites or sanitizes
// x-forwarded-for (or sets x-real-ip); a directly exposed deployment must not
// trust client-supplied forwarding headers.
const rateLimiter = createInMemoryRateLimiter({ limit: 20, windowMs: 60_000 });

export const GET = createPdfRouteHandler({
	getProfileBySlug: getPublicProfileBySlug,
	appUrl: env.NEXT_PUBLIC_APP_URL,
	renderer,
	rateLimiter,
});
