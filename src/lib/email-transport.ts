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
	auth?: { user: string; pass: string };
};

/**
 * Implicit TLS is used only on port 465 (SMTPS). Every other port starts in
 * plaintext and upgrades through STARTTLS, which is what Nodemailer expects
 * from `secure: false`.
 */
const IMPLICIT_TLS_PORT = 465;

/**
 * Pure builder for the Nodemailer transport options.
 *
 * SMTP authentication is optional so local Mailpit keeps working without
 * credentials, but a half-configured pair is rejected instead of silently
 * sending unauthenticated mail.
 */
export function buildSmtpTransportOptions({
	host,
	port,
	user,
	password,
}: SmtpTransportInput): SmtpTransportOptions {
	const hasUser = user !== undefined && user !== "";
	const hasPassword = password !== undefined && password !== "";

	if (hasUser !== hasPassword) {
		throw new Error("SMTP_USER and SMTP_PASSWORD must be provided together");
	}

	return {
		host,
		port,
		secure: port === IMPLICIT_TLS_PORT,
		...(hasUser && hasPassword ? { auth: { user, pass: password } } : {}),
	};
}
