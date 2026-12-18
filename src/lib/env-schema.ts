import { z } from "zod";

function emptyToUndefined(value: unknown): unknown {
	return value === "" ? undefined : value;
}

function blankToUndefined(value: unknown): unknown {
	return typeof value === "string" && value.trim() === "" ? undefined : value;
}

/**
 * Validated environment variables for the application.
 *
 * Pure module: safe to import from tests and CI jobs without a real
 * environment. The eager parse lives in `env.ts`.
 *
 * Server-only by discipline: never import this module from a client
 * component.
 */
const postgresUrl = z.url({
	protocol: /^postgres(ql)?$/,
});

export const envSchema = z
	.object({
		DATABASE_URL: postgresUrl,
		DATABASE_TEST_URL: postgresUrl,
		BETTER_AUTH_SECRET: z.string().min(32),
		BETTER_AUTH_URL: z.url(),
		GITHUB_CLIENT_ID: z.string().min(1).optional(),
		GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
		SMTP_HOST: z.string().min(1),
		SMTP_PORT: z.coerce.number().int().positive().default(1025),
		SMTP_USER: z.preprocess(blankToUndefined, z.string().min(1).optional()),
		SMTP_PASSWORD: z.preprocess(blankToUndefined, z.string().min(1).optional()),
		SMTP_FROM: z.string().min(1),
		NEXT_PUBLIC_APP_URL: z.url(),
		LOG_LEVEL: z.preprocess(
			emptyToUndefined,
			z.enum(["debug", "info", "warn", "error"]).default("info"),
		),
		ERROR_REPORTING_URL: z.preprocess(emptyToUndefined, z.url().optional()),
		ERROR_REPORTING_TOKEN: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
	})
	.superRefine((value, ctx) => {
		const hasUser = value.SMTP_USER !== undefined;
		const hasPassword = value.SMTP_PASSWORD !== undefined;

		if (hasUser === hasPassword) {
			return;
		}

		ctx.addIssue({
			code: "custom",
			path: [hasUser ? "SMTP_PASSWORD" : "SMTP_USER"],
			message: "SMTP_USER and SMTP_PASSWORD must be provided together",
		});
	});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
	return envSchema.parse(source);
}
