import nodemailer from "nodemailer";
import { createEmailSender } from "@/lib/email-sender";
import { buildSmtpTransportOptions } from "@/lib/email-transport";
import { env } from "@/lib/env";

export type { EmailSender, SendEmailInput } from "@/lib/email-sender";

const transporter = nodemailer.createTransport(
	buildSmtpTransportOptions({
		host: env.SMTP_HOST,
		port: env.SMTP_PORT,
		user: env.SMTP_USER,
		password: env.SMTP_PASSWORD,
	}),
);

export const sendEmail = createEmailSender({ transport: transporter, from: env.SMTP_FROM });
