import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ResetPasswordForm } from "./reset-password-form";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
const { resetPassword } = vi.hoisted(() => ({ resetPassword: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/auth-client", () => ({ authClient: { resetPassword } }));

describe("ResetPasswordForm", () => {
	beforeEach(() => {
		push.mockReset();
		resetPassword.mockReset();
		resetPassword.mockResolvedValue({ data: { status: true }, error: null });
	});

	it("should show the invalid link message when the token is missing", () => {
		render(<ResetPasswordForm token={null} />);

		expect(screen.getByText("Link inválido ou expirado.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Solicitar novo link" })).toHaveAttribute(
			"href",
			"/forgot-password",
		);
		expect(screen.queryByRole("button", { name: "Salvar nova senha" })).not.toBeInTheDocument();
	});

	it("should require a password with at least eight characters", async () => {
		const user = userEvent.setup();
		render(<ResetPasswordForm token="token-123" />);

		await user.type(screen.getByLabelText("Nova senha"), "short");
		await user.type(screen.getByLabelText("Confirmar nova senha"), "short");
		await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"A senha deve ter pelo menos 8 caracteres.",
		);
		expect(resetPassword).not.toHaveBeenCalled();
	});

	it("should reject a mismatched confirmation", async () => {
		const user = userEvent.setup();
		render(<ResetPasswordForm token="token-123" />);

		await user.type(screen.getByLabelText("Nova senha"), "newpassword123");
		const confirmPassword = screen.getByLabelText("Confirmar nova senha");
		await user.type(confirmPassword, "different123");
		await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));

		expect(await screen.findByText("As senhas não coincidem.")).toBeInTheDocument();
		expect(confirmPassword).toHaveAttribute("aria-invalid", "true");
		expect(confirmPassword).toHaveAccessibleDescription("As senhas não coincidem.");
		expect(resetPassword).not.toHaveBeenCalled();
	});

	it("should show the invalid link message when the reset fails", async () => {
		const user = userEvent.setup();
		resetPassword.mockResolvedValue({
			data: null,
			error: { code: "INVALID_TOKEN", message: "invalid" },
		});
		render(<ResetPasswordForm token="token-123" />);

		await user.type(screen.getByLabelText("Nova senha"), "newpassword123");
		await user.type(screen.getByLabelText("Confirmar nova senha"), "newpassword123");
		await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));

		expect(await screen.findByText("Link inválido ou expirado.")).toBeInTheDocument();
		expect(push).not.toHaveBeenCalled();
	});

	it("should submit the token and route to login on success", async () => {
		const user = userEvent.setup();
		render(<ResetPasswordForm token="token-123" />);

		await user.type(screen.getByLabelText("Nova senha"), "newpassword123");
		await user.type(screen.getByLabelText("Confirmar nova senha"), "newpassword123");
		await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));

		expect(resetPassword).toHaveBeenCalledWith({
			newPassword: "newpassword123",
			token: "token-123",
		});
		expect(push).toHaveBeenCalledWith("/login");
	});
});
