import type { BetterAuthOptions } from "better-auth";
import type { EmailSender } from "@/lib/email-sender";
import { resetPasswordEmailHtml, verificationEmailHtml } from "@/lib/email-templates";

export interface AuthConfigDeps {
	baseURL: string;
	secret: string;
	database: BetterAuthOptions["database"];
	sendEmail: EmailSender;
	github?: { clientId: string; clientSecret: string };
}

export function createAuthConfig(deps: AuthConfigDeps): BetterAuthOptions {
	return {
		baseURL: deps.baseURL,
		secret: deps.secret,
		database: deps.database,
		emailAndPassword: {
			enabled: true,
			requireEmailVerification: true,
			minPasswordLength: 8,
			sendResetPassword: async ({ user, url }) => {
				await deps.sendEmail({
					to: user.email,
					...resetPasswordEmailHtml({ name: user.name, url }),
				});
			},
		},
		emailVerification: {
			sendVerificationEmail: async ({ user, url }) => {
				await deps.sendEmail({
					to: user.email,
					...verificationEmailHtml({ name: user.name, url }),
				});
			},
			sendOnSignIn: true,
		},
		socialProviders: deps.github ? { github: deps.github } : {},
		user: { deleteUser: { enabled: true } },
	};
}
