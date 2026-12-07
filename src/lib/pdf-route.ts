import type { ProfileWithRelations } from "@/lib/db/schema";
import {
	clientIpFromHeaders,
	type RateLimitDecision,
	type RateLimiter,
	rateLimitHeaders,
} from "@/lib/rate-limit";
import { normalizeSlug } from "@/lib/slug";
import { type PdfRenderer, renderProfilePdfResponse } from "./pdf";

export interface PdfRouteDeps {
	getProfileBySlug: (slug: string) => Promise<Pick<ProfileWithRelations, "slug"> | null>;
	appUrl: string;
	renderer: PdfRenderer;
	rateLimiter: RateLimiter;
}

function notFound(): Response {
	return new Response(null, { status: 404 });
}

function rateLimitedResponse(decision: RateLimitDecision): Response {
	return Response.json(
		{ error: "RATE_LIMITED" },
		{
			status: 429,
			headers: {
				"cache-control": "no-store",
				"retry-after": String(decision.retryAfterSeconds),
				...rateLimitHeaders(decision),
			},
		},
	);
}

function withRateLimitHeaders(response: Response, decision: RateLimitDecision): Response {
	const headers = rateLimitHeaders(decision);
	try {
		for (const [name, value] of Object.entries(headers)) {
			response.headers.set(name, value);
		}
		return response;
	} catch {
		// A guarded Response (e.g. one produced by fetch) rejects header
		// mutation, so rebuild it while preserving status, body and headers.
		const merged = new Headers(response.headers);
		for (const [name, value] of Object.entries(headers)) {
			merged.set(name, value);
		}
		return new Response(response.body, {
			status: response.status,
			statusText: response.statusText,
			headers: merged,
		});
	}
}

export function createPdfRouteHandler(deps: PdfRouteDeps) {
	return async function handlePdfRequest(
		request: Request,
		{ params }: { params: Promise<{ slug: string }> },
	): Promise<Response> {
		const decision = deps.rateLimiter.check(clientIpFromHeaders(request.headers));
		if (!decision.allowed) return rateLimitedResponse(decision);

		const { slug: rawSlug } = await params;
		const slug = normalizeSlug(rawSlug);
		if (!slug) return withRateLimitHeaders(notFound(), decision);

		const profile = await deps.getProfileBySlug(slug);
		if (!profile) return withRateLimitHeaders(notFound(), decision);

		const currentSlug = profile.slug ?? slug;
		const baseUrl = deps.appUrl.replace(/\/+$/, "");
		const printUrl = `${baseUrl}/${currentSlug}/print`;

		return withRateLimitHeaders(
			await renderProfilePdfResponse(deps.renderer, printUrl, currentSlug),
			decision,
		);
	};
}
