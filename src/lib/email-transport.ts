export type SmtpTransportInput = {
	host: string;
	port: number;
	user?: string;
	password?: string;
};

export type SmtpTransportOptions = {
	host: string;
	port: number;
	secure: boolean;
	requireTLS?: boolean;
	auth?: { user: string; pass: string };
};

/**
 * Implicit TLS is used only on port 465 (SMTPS). Every other port starts in
 * plaintext and upgrades through STARTTLS, which is what Nodemailer expects
 * from `secure: false`.
 */
const IMPLICIT_TLS_PORT = 465;

function isSet(value: string | undefined): value is string {
	return value !== undefined && value.trim() !== "";
}

/**
 * Pure builder for the Nodemailer transport options.
 *
 * SMTP authentication is optional so local Mailpit keeps working without
 * credentials, but a half-configured pair is rejected instead of silently
 * sending unauthenticated mail. When credentials are present `requireTLS`
 * makes Nodemailer fail closed rather than fall back to plaintext if the
 * server does not offer STARTTLS.
 */
export function buildSmtpTransportOptions({
	host,
	port,
	user,
	password,
}: SmtpTransportInput): SmtpTransportOptions {
	const hasUser = isSet(user);
	const hasPassword = isSet(password);

	if (hasUser !== hasPassword) {
		throw new Error("SMTP_USER and SMTP_PASSWORD must be provided together");
	}

	const base = { host, port, secure: port === IMPLICIT_TLS_PORT };

	if (!hasUser) {
		return base;
	}

	return {
		...base,
		requireTLS: true,
		auth: { user: user ?? "", pass: password ?? "" },
	};
}
