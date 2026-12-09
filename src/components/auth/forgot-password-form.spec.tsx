import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForgotPasswordForm } from "./forgot-password-form";

const { requestPasswordReset } = vi.hoisted(() => ({ requestPasswordReset: vi.fn() }));

vi.mock("@/lib/auth-client", () => ({ authClient: { requestPasswordReset } }));

describe("ForgotPasswordForm", () => {
	beforeEach(() => {
		requestPasswordReset.mockReset();
		requestPasswordReset.mockResolvedValue({ data: { status: true }, error: null });
		process.env.NEXT_PUBLIC_APP_URL = "https://foliocraft.app";
	});

	it("should show a field error for an invalid email", async () => {
		const user = userEvent.setup();
		render(<ForgotPasswordForm />);

		const email = screen.getByLabelText("E-mail");
		await user.type(email, "not-an-email");
		await user.click(screen.getByRole("button", { name: "Enviar link" }));

		expect(await screen.findByRole("alert")).toHaveTextContent("Informe um e-mail válido.");
		expect(email).toHaveAttribute("aria-invalid", "true");
		expect(email).toHaveAccessibleDescription("Informe um e-mail válido.");
		expect(requestPasswordReset).not.toHaveBeenCalled();
	});

	it("should request a reset link with the app redirect and confirm", async () => {
		const user = userEvent.setup();
		render(<ForgotPasswordForm />);

		await user.type(screen.getByLabelText("E-mail"), "marina@example.com");
		await user.click(screen.getByRole("button", { name: "Enviar link" }));

		expect(requestPasswordReset).toHaveBeenCalledWith({
			email: "marina@example.com",
			redirectTo: "https://foliocraft.app/reset-password",
		});
		expect(
			await screen.findByText(
				"Se existir uma conta com esse e-mail, o link de recuperação foi enviado.",
			),
		).toBeInTheDocument();
	});
});
