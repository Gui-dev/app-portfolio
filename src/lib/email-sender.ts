export type SendEmailInput = {
	to: string;
	subject: string;
	html: string;
};

export type EmailSender = (input: SendEmailInput) => Promise<void>;

export interface MailTransport {
	sendMail(message: { from: string; to: string; subject: string; html: string }): Promise<unknown>;
}

export interface EmailSenderDeps {
	transport: MailTransport;
	from: string;
}

export function createEmailSender({ transport, from }: EmailSenderDeps): EmailSender {
	return async function sendEmail({ to, subject, html }: SendEmailInput): Promise<void> {
		await transport.sendMail({ from, to, subject, html });
	};
}
