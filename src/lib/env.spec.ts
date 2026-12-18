import { describe, expect, it } from "vitest";
import { parseEnv } from "./env-schema";

const validEnv = {
	DATABASE_URL: "postgresql://foliocraft:foliocraft@localhost:5432/foliocraft",
	DATABASE_TEST_URL: "postgresql://foliocraft:foliocraft@localhost:5432/foliocraft_test",
	BETTER_AUTH_SECRET: "0123456789abcdef0123456789abcdef",
	BETTER_AUTH_URL: "http://localhost:3000",
	SMTP_HOST: "localhost",
	SMTP_FROM: "FolioCraft <no-reply@foliocraft.local>",
	NEXT_PUBLIC_APP_URL: "http://localhost:3000",
};

describe("envSchema", () => {
	it("should reject a missing DATABASE_URL", () => {
		const { DATABASE_URL: _missing, ...withoutDatabaseUrl } = validEnv;

		expect(() => parseEnv(withoutDatabaseUrl)).toThrow(
			expect.objectContaining({ name: "ZodError" }),
		);
	});

	it.each(["mysql", "https"])("should reject a non-postgres DATABASE_URL (%s)", (scheme) => {
		expect(() =>
			parseEnv({ ...validEnv, DATABASE_URL: `${scheme}://user:pass@localhost:5432/foliocraft` }),
		).toThrow(expect.objectContaining({ name: "ZodError" }));
	});

	it("should reject a non-postgres DATABASE_TEST_URL", () => {
		expect(() =>
			parseEnv({ ...validEnv, DATABASE_TEST_URL: "mysql://user:pass@localhost:3306/foliocraft" }),
		).toThrow(expect.objectContaining({ name: "ZodError" }));
	});

	it("should accept the postgres:// alias for both database URLs", () => {
		const parsed = parseEnv({
			...validEnv,
			DATABASE_URL: "postgres://user:pass@localhost:5432/foliocraft",
			DATABASE_TEST_URL: "postgres://user:pass@localhost:5432/foliocraft_test",
		});

		expect(parsed.DATABASE_URL).toContain("postgres://");
		expect(parsed.DATABASE_TEST_URL).toContain("postgres://");
	});

	it("should default SMTP_PORT to 1025", () => {
		const parsed = parseEnv(validEnv);

		expect(parsed.SMTP_PORT).toBe(1025);
	});

	it("should accept SMTP credentials", () => {
		const parsed = parseEnv({
			...validEnv,
			SMTP_USER: "resend",
			SMTP_PASSWORD: "re_test",
		});

		expect(parsed.SMTP_USER).toBe("resend");
		expect(parsed.SMTP_PASSWORD).toBe("re_test");
	});

	it("should leave SMTP credentials unset by default", () => {
		const parsed = parseEnv(validEnv);

		expect(parsed.SMTP_USER).toBeUndefined();
		expect(parsed.SMTP_PASSWORD).toBeUndefined();
	});

	it("should treat empty SMTP credentials as unset", () => {
		const parsed = parseEnv({
			...validEnv,
			SMTP_USER: "",
			SMTP_PASSWORD: "",
		});

		expect(parsed.SMTP_USER).toBeUndefined();
		expect(parsed.SMTP_PASSWORD).toBeUndefined();
	});

	it("should reject SMTP credentials provided without their pair", () => {
		expect(() => parseEnv({ ...validEnv, SMTP_USER: "resend" })).toThrow(
			expect.objectContaining({ name: "ZodError" }),
		);
		expect(() => parseEnv({ ...validEnv, SMTP_PASSWORD: "re_test" })).toThrow(
			expect.objectContaining({ name: "ZodError" }),
		);
	});

	it("should treat whitespace-only SMTP credentials as unset", () => {
		const parsed = parseEnv({
			...validEnv,
			SMTP_USER: "   ",
			SMTP_PASSWORD: "   ",
		});

		expect(parsed.SMTP_USER).toBeUndefined();
		expect(parsed.SMTP_PASSWORD).toBeUndefined();
	});

	it.each([
		{ label: "whitespace user with a password", SMTP_USER: "   ", SMTP_PASSWORD: "re_test" },
		{ label: "whitespace password with a user", SMTP_USER: "resend", SMTP_PASSWORD: "   " },
	])("should reject a $label", ({ SMTP_USER, SMTP_PASSWORD }) => {
		expect(() => parseEnv({ ...validEnv, SMTP_USER, SMTP_PASSWORD })).toThrow(
			expect.objectContaining({ name: "ZodError" }),
		);
	});

	it("should default LOG_LEVEL to info", () => {
		const parsed = parseEnv(validEnv);

		expect(parsed.LOG_LEVEL).toBe("info");
	});

	it("should accept the optional error reporting settings", () => {
		const parsed = parseEnv({
			...validEnv,
			LOG_LEVEL: "debug",
			ERROR_REPORTING_URL: "https://errors.example.com/report",
			ERROR_REPORTING_TOKEN: "secret-token",
		});

		expect(parsed.LOG_LEVEL).toBe("debug");
		expect(parsed.ERROR_REPORTING_URL).toBe("https://errors.example.com/report");
		expect(parsed.ERROR_REPORTING_TOKEN).toBe("secret-token");
	});

	it("should reject an unknown LOG_LEVEL", () => {
		expect(() => parseEnv({ ...validEnv, LOG_LEVEL: "verbose" })).toThrow(
			expect.objectContaining({ name: "ZodError" }),
		);
	});

	it("should treat empty optional values as unset", () => {
		const parsed = parseEnv({
			...validEnv,
			LOG_LEVEL: "",
			ERROR_REPORTING_URL: "",
			ERROR_REPORTING_TOKEN: "",
		});

		expect(parsed.LOG_LEVEL).toBe("info");
		expect(parsed.ERROR_REPORTING_URL).toBeUndefined();
		expect(parsed.ERROR_REPORTING_TOKEN).toBeUndefined();
	});
});
