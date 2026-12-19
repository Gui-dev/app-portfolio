import type { NextConfig } from "next";
import { buildSecurityHeaderRules } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
	output: "standalone",
	serverExternalPackages: ["puppeteer-core", "@sparticuz/chromium"],
	// The serverless Chromium archive is read from disk at runtime through a
	// dynamic path, so Next's file tracer misses it; include it for the PDF route.
	// Target the pnpm store path directly: globbing the hoisted node_modules
	// symlink traces through a symlinked directory, which Vercel rejects when
	// packaging serverless functions.
	outputFileTracingIncludes: {
		"/api/pdf/**": [
			"./node_modules/.pnpm/@sparticuz+chromium@*/node_modules/@sparticuz/chromium/bin/**",
		],
	},
	poweredByHeader: false,
	async headers() {
		return buildSecurityHeaderRules({ production: process.env.NODE_ENV === "production" });
	},
};

export default nextConfig;
