import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthConfig } from "@/lib/auth-config";
import { db } from "@/lib/db/client";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";

export const auth = betterAuth(
	createAuthConfig({
		baseURL: env.BETTER_AUTH_URL,
		secret: env.BETTER_AUTH_SECRET,
		database: drizzleAdapter(db, { provider: "pg" }),
		sendEmail,
		github:
			env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
				? { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET }
				: undefined,
	}),
);
