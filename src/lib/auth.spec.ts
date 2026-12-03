import { beforeEach, describe, expect, it, vi } from "vitest";

const envState = vi.hoisted(() => ({
	BETTER_AUTH_URL: "http://localhost:3000",
	BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-chars-long",
	GITHUB_CLIENT_ID: "",
	GITHUB_CLIENT_SECRET: "",
}));

const { sendEmail, betterAuth } = vi.hoisted(() => ({
	sendEmail: vi.fn(),
	betterAuth: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: envState }));
vi.mock("@/lib/db/client", () => ({ db: {} }));
vi.mock("@/lib/email", () => ({ sendEmail }));
vi.mock("better-auth", () => ({ betterAuth }));
vi.mock("better-auth/adapters/drizzle", () => ({ drizzleAdapter: vi.fn(() => "adapter") }));

type AuthConfig = {
	emailAndPassword: {
		sendResetPassword: (input: {
			user: { email: string; name: string };
			url: string;
		}) => Promise<void>;
	};
	emailVerification: {
		sendVerificationEmail: (input: {
			user: { email: string; name: string };
			url: string;
		}) => Promise<void>;
	};
	socialProviders: Record<string, { clientId: string; clientSecret: string }>;
	user: { deleteUser: { enabled: boolean } };
};

async function loadAuthConfig(): Promise<AuthConfig> {
	betterAuth.mockImplementation((config: AuthConfig) => ({ api: {}, config }));
	vi.resetModules();
	const { auth } = await import("./auth");
	return (auth as unknown as { config: AuthConfig }).config;
}

describe("auth configuration", () => {
	beforeEach(() => {
		sendEmail.mockReset();
		sendEmail.mockResolvedValue(undefined);
		betterAuth.mockReset();
		envState.GITHUB_CLIENT_ID = "";
		envState.GITHUB_CLIENT_SECRET = "";
	});

	it("should send the password reset email through the mailer", async () => {
		const config = await loadAuthConfig();

		await config.emailAndPassword.sendResetPassword({
			user: { email: "marina@example.com", name: "Marina" },
			url: "https://foliocraft.app/reset-password?token=abc",
		});

		expect(sendEmail).toHaveBeenCalledWith({
			to: "marina@example.com",
			subject: "Redefina sua senha — FolioCraft",
			html: expect.stringContaining("https://foliocraft.app/reset-password?token=abc"),
		});
	});

	it("should send the verification email through the mailer", async () => {
		const config = await loadAuthConfig();

		await config.emailVerification.sendVerificationEmail({
			user: { email: "marina@example.com", name: "Marina" },
			url: "https://foliocraft.app/api/auth/verify-email?token=abc",
		});

		expect(sendEmail).toHaveBeenCalledWith({
			to: "marina@example.com",
			subject: "Confirme seu email — FolioCraft",
			html: expect.stringContaining("https://foliocraft.app/api/auth/verify-email?token=abc"),
		});
	});

	it("should register the GitHub provider when both credentials are set", async () => {
		envState.GITHUB_CLIENT_ID = "client-id";
		envState.GITHUB_CLIENT_SECRET = "client-secret";

		const config = await loadAuthConfig();

		expect(config.socialProviders).toEqual({
			github: { clientId: "client-id", clientSecret: "client-secret" },
		});
	});

	it("should omit the social providers when GitHub is not configured", async () => {
		envState.GITHUB_CLIENT_ID = "client-id";
		envState.GITHUB_CLIENT_SECRET = "";

		const config = await loadAuthConfig();

		expect(config.socialProviders).toEqual({});
		expect(config.user.deleteUser.enabled).toBe(true);
	});
});
