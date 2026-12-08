import type { NextConfig } from "next";
import { buildSecurityHeaderRules } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
	output: "standalone",
	serverExternalPackages: ["playwright"],
	poweredByHeader: false,
	async headers() {
		return buildSecurityHeaderRules({ production: process.env.NODE_ENV === "production" });
	},
};

export default nextConfig;
