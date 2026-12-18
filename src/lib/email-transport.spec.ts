import { describe, expect, it } from "vitest";
import { buildSmtpTransportOptions } from "@/lib/email-transport";

describe("buildSmtpTransportOptions", () => {
	it.each([
		{ port: 465, secure: true },
		{ port: 587, secure: false },
		{ port: 1025, secure: false },
	])("should set secure to $secure for port $port", ({ port, secure }) => {
		const options = buildSmtpTransportOptions({ host: "smtp.example.com", port });

		expect(options.secure).toBe(secure);
	});

	it("should include auth when both credentials are set", () => {
		const options = buildSmtpTransportOptions({
			host: "smtp.resend.com",
			port: 587,
			user: "resend",
			password: "re_test",
		});

		expect(options.auth).toEqual({ user: "resend", pass: "re_test" });
	});

	it("should require TLS when credentials are set", () => {
		const options = buildSmtpTransportOptions({
			host: "smtp.resend.com",
			port: 587,
			user: "resend",
			password: "re_test",
		});

		expect(options.requireTLS).toBe(true);
	});

	it("should omit auth when neither credential is set", () => {
		const options = buildSmtpTransportOptions({ host: "localhost", port: 1025 });

		expect(options.auth).toBeUndefined();
	});

	it("should not require TLS when no credentials are set", () => {
		const options = buildSmtpTransportOptions({ host: "localhost", port: 1025 });

		expect(options.requireTLS).toBeUndefined();
	});

	it("should treat empty credentials as unset", () => {
		const options = buildSmtpTransportOptions({
			host: "localhost",
			port: 1025,
			user: "",
			password: "",
		});

		expect(options.auth).toBeUndefined();
	});

	it("should treat whitespace-only credentials as unset", () => {
		const options = buildSmtpTransportOptions({
			host: "localhost",
			port: 1025,
			user: "   ",
			password: "   ",
		});

		expect(options.auth).toBeUndefined();
	});

	it.each([
		{ label: "user", user: "resend" },
		{ label: "password", password: "re_test" },
		{ label: "whitespace user", user: "   ", password: "re_test" },
		{ label: "whitespace password", user: "resend", password: "   " },
	])("should reject a $label without its pair", ({ user, password }) => {
		expect(() =>
			buildSmtpTransportOptions({
				host: "smtp.resend.com",
				port: 587,
				user,
				password,
			}),
		).toThrow("SMTP_USER and SMTP_PASSWORD must be provided together");
	});
});
