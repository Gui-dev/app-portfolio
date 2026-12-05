import { describe, expect, it, vi } from "vitest";
import { createEmailSender, type EmailSenderDeps, type MailTransport } from "@/lib/email-sender";

const FROM = "FolioCraft <no-reply@foliocraft.test>";

function fakeDeps(transport?: MailTransport): EmailSenderDeps {
	return {
		transport: transport ?? { sendMail: vi.fn(async () => undefined) },
		from: FROM,
	};
}

describe("createEmailSender", () => {
	it("should send the message through the transport with the configured from", async () => {
		const sendMail = vi.fn(async () => undefined);
		const deps = fakeDeps({ sendMail });
		const sendEmail = createEmailSender(deps);

		await sendEmail({
			to: "marina@example.com",
			subject: "Confirme seu email — FolioCraft",
			html: "<p>hello</p>",
		});

		expect(sendMail).toHaveBeenCalledTimes(1);
		expect(sendMail).toHaveBeenCalledWith({
			from: FROM,
			to: "marina@example.com",
			subject: "Confirme seu email — FolioCraft",
			html: "<p>hello</p>",
		});
	});

	it("should reject with the transport error when sendMail rejects", async () => {
		const error = new Error("smtp is down");
		const deps = fakeDeps({ sendMail: vi.fn(async () => Promise.reject(error)) });
		const sendEmail = createEmailSender(deps);

		await expect(
			sendEmail({ to: "marina@example.com", subject: "Hi", html: "<p>hello</p>" }),
		).rejects.toBe(error);
	});

	it("should reject with the transport error when sendMail throws synchronously", async () => {
		const error = new Error("bad transport options");
		const deps = fakeDeps({
			sendMail: vi.fn(() => {
				throw error;
			}),
		});
		const sendEmail = createEmailSender(deps);

		await expect(
			sendEmail({ to: "marina@example.com", subject: "Hi", html: "<p>hello</p>" }),
		).rejects.toBe(error);
	});

	it("should resolve undefined when the transport succeeds", async () => {
		const sendMail = vi.fn(async () => undefined);
		const sendEmail = createEmailSender(fakeDeps({ sendMail }));

		await expect(
			sendEmail({ to: "marina@example.com", subject: "Hi", html: "<p>hello</p>" }),
		).resolves.toBeUndefined();
		expect(sendMail).toHaveBeenCalledTimes(1);
	});
});
