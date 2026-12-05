import type { BetterAuthOptions } from "better-auth";
import { describe, expect, it, vi } from "vitest";
import { createAuthConfig } from "@/lib/auth-config";

type AuthUser = { email: string; name: string };

type AuthConfig = {
	baseURL: string;
	secret: string;
	database: unknown;
	emailAndPassword: {
		enabled: boolean;
		requireEmailVerification: boolean;
		minPasswordLength: number;
		sendResetPassword: (input: { user: AuthUser; url: string }) => Promise<void>;
	};
	emailVerification: {
		sendVerificationEmail: (input: { user: AuthUser; url: string }) => Promise<void>;
		sendOnSignIn: boolean;
	};
	socialProviders: Record<string, { clientId: string; clientSecret: string }>;
	user: { deleteUser: { enabled: boolean } };
};

const DATABASE = { sentinel: "database" } as unknown as BetterAuthOptions["database"];

function createConfig(overrides: Partial<Parameters<typeof createAuthConfig>[0]> = {}): AuthConfig {
	return createAuthConfig({
		baseURL: "http://localhost:3000",
		secret: "test-secret-that-is-at-least-32-chars-long",
		database: DATABASE,
		sendEmail: vi.fn(async () => undefined),
		...overrides,
	}) as unknown as AuthConfig;
}

describe("createAuthConfig", () => {
	it("should wire the base url, secret, database and user deletion", () => {
		const config = createConfig();

		expect(config.baseURL).toBe("http://localhost:3000");
		expect(config.secret).toBe("test-secret-that-is-at-least-32-chars-long");
		expect(config.database).toBe(DATABASE);
		expect(config.emailAndPassword.enabled).toBe(true);
		expect(config.emailAndPassword.requireEmailVerification).toBe(true);
		expect(config.emailAndPassword.minPasswordLength).toBe(8);
		expect(config.emailVerification.sendOnSignIn).toBe(true);
		expect(config.user.deleteUser.enabled).toBe(true);
	});

	it("should send the reset password email with the escaped name and url", async () => {
		const sendEmail = vi.fn(async () => undefined);
		const config = createConfig({ sendEmail });
		const url = "https://foliocraft.app/reset-password?token=abc";

		await config.emailAndPassword.sendResetPassword({
			user: { email: "marina@example.com", name: "Marina & Lucas" },
			url,
		});

		expect(sendEmail).toHaveBeenCalledTimes(1);
		expect(sendEmail).toHaveBeenCalledWith({
			to: "marina@example.com",
			subject: "Redefina sua senha — FolioCraft",
			html: expect.stringContaining(url),
		});
		expect(sendEmail).toHaveBeenCalledWith(
			expect.objectContaining({ html: expect.stringContaining("Marina &amp; Lucas") }),
		);
	});

	it("should send the verification email with the url", async () => {
		const sendEmail = vi.fn(async () => undefined);
		const config = createConfig({ sendEmail });
		const url = "https://foliocraft.app/api/auth/verify-email?token=abc";

		await config.emailVerification.sendVerificationEmail({
			user: { email: "marina@example.com", name: "Marina" },
			url,
		});

		expect(sendEmail).toHaveBeenCalledTimes(1);
		expect(sendEmail).toHaveBeenCalledWith({
			to: "marina@example.com",
			subject: "Confirme seu email — FolioCraft",
			html: expect.stringContaining(url),
		});
	});

	it("should register the GitHub provider when both credentials are supplied", () => {
		const config = createConfig({
			github: { clientId: "client-id", clientSecret: "client-secret" },
		});

		expect(config.socialProviders).toEqual({
			github: { clientId: "client-id", clientSecret: "client-secret" },
		});
	});

	it("should omit the social providers when GitHub is not supplied", () => {
		const config = createConfig();

		expect(config.socialProviders).toEqual({});
	});

	it("should reject the reset password callback when sending fails", async () => {
		const error = new Error("smtp is down");
		const config = createConfig({ sendEmail: vi.fn(async () => Promise.reject(error)) });

		await expect(
			config.emailAndPassword.sendResetPassword({
				user: { email: "marina@example.com", name: "Marina" },
				url: "https://foliocraft.app/reset-password?token=abc",
			}),
		).rejects.toBe(error);
	});

	it("should reject the verification callback when sending fails", async () => {
		const error = new Error("smtp is down");
		const config = createConfig({ sendEmail: vi.fn(async () => Promise.reject(error)) });

		await expect(
			config.emailVerification.sendVerificationEmail({
				user: { email: "marina@example.com", name: "Marina" },
				url: "https://foliocraft.app/api/auth/verify-email?token=abc",
			}),
		).rejects.toBe(error);
	});
});
