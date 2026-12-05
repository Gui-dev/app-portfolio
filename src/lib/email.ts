import nodemailer from "nodemailer";
import { createEmailSender } from "@/lib/email-sender";
import { env } from "@/lib/env";

export type { EmailSender, SendEmailInput } from "@/lib/email-sender";

const transporter = nodemailer.createTransport({
	host: env.SMTP_HOST,
	port: env.SMTP_PORT,
	secure: false,
});

export const sendEmail = createEmailSender({ transport: transporter, from: env.SMTP_FROM });
