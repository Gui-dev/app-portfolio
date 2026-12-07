export interface SecurityHeader {
	key: string;
	value: string;
}

export interface SecurityHeaderOptions {
	production?: boolean;
}

/**
 * Static security policy for the production deployment.
 *
 * `'unsafe-inline'` is required by Next's inline bootstrap scripts and inline
 * styles. A nonce or hash policy would force every page to render dynamically,
 * which would break the public pages' SSG + ISR requirement, so the policy is
 * deliberately static. Development additionally allows `'unsafe-eval'` for the
 * dev overlay and `ws:`/`wss:` for the HMR websocket.
 *
 * `connect-src 'self'` assumes the app is served from the same origin as
 * `NEXT_PUBLIC_APP_URL`: the auth client bakes that absolute URL into its
 * requests, so serving the app on a different host or port (www vs apex,
 * preview domains, a proxied origin) would block sign-in under this policy.
 */
export function buildContentSecurityPolicy(options: SecurityHeaderOptions = {}): string {
	const production = options.production ?? false;
	const directives = [
		"default-src 'self'",
		"base-uri 'self'",
		"form-action 'self'",
		"frame-ancestors 'none'",
		"object-src 'none'",
		`script-src 'self' 'unsafe-inline'${production ? "" : " 'unsafe-eval'"}`,
		"style-src 'self' 'unsafe-inline'",
		"img-src 'self' data: blob:",
		"font-src 'self' data:",
		`connect-src 'self'${production ? "" : " ws: wss:"}`,
		"manifest-src 'self'",
		"media-src 'self'",
		"worker-src 'self' blob:",
	];

	if (production) directives.push("upgrade-insecure-requests");

	return directives.join("; ");
}

export function buildSecurityHeaders(options: SecurityHeaderOptions = {}): SecurityHeader[] {
	const production = options.production ?? false;
	const headers: SecurityHeader[] = [
		{ key: "content-security-policy", value: buildContentSecurityPolicy(options) },
		{ key: "x-content-type-options", value: "nosniff" },
		{ key: "referrer-policy", value: "strict-origin-when-cross-origin" },
		{ key: "x-frame-options", value: "DENY" },
		{
			key: "permissions-policy",
			value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
		},
		{ key: "cross-origin-opener-policy", value: "same-origin" },
		{ key: "cross-origin-resource-policy", value: "same-origin" },
	];

	if (production) {
		headers.push({
			key: "strict-transport-security",
			value: "max-age=31536000; includeSubDomains",
		});
	}

	return headers;
}

export function buildSecurityHeaderRules(
	options: SecurityHeaderOptions = {},
): Array<{ source: string; headers: SecurityHeader[] }> {
	return [{ source: "/(.*)", headers: buildSecurityHeaders(options) }];
}
