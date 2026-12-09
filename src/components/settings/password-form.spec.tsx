import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordForm } from "./password-form";

const { changePassword } = vi.hoisted(() => ({ changePassword: vi.fn() }));

vi.mock("@/lib/auth-client", () => ({
	authClient: { changePassword },
}));

describe("PasswordForm", () => {
	beforeEach(() => {
		changePassword.mockReset();
	});

	it("should require the current password", async () => {
		const user = userEvent.setup();
		render(<PasswordForm />);

		await user.type(screen.getByLabelText("Nova senha"), "newpassword123");
		await user.type(screen.getByLabelText("Confirmar nova senha"), "newpassword123");
		const currentPassword = screen.getByLabelText("Senha atual");
		await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));

		expect(await screen.findByText("Informe sua senha atual.")).toBeInTheDocument();
		expect(currentPassword).toHaveAttribute("aria-invalid", "true");
		expect(currentPassword).toHaveAccessibleDescription("Informe sua senha atual.");
		expect(changePassword).not.toHaveBeenCalled();
	});

	it("should reject mismatched new passwords", async () => {
		const user = userEvent.setup();
		render(<PasswordForm />);

		await user.type(screen.getByLabelText("Senha atual"), "password123");
		await user.type(screen.getByLabelText("Nova senha"), "newpassword123");
		await user.type(screen.getByLabelText("Confirmar nova senha"), "different123");
		await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));

		expect(await screen.findByText("As senhas não coincidem.")).toBeInTheDocument();
		expect(changePassword).not.toHaveBeenCalled();
	});

	it("should show success after a valid change", async () => {
		const user = userEvent.setup();
		changePassword.mockResolvedValue({ data: { status: true }, error: null });
		render(<PasswordForm />);

		await user.type(screen.getByLabelText("Senha atual"), "password123");
		await user.type(screen.getByLabelText("Nova senha"), "newpassword123");
		await user.type(screen.getByLabelText("Confirmar nova senha"), "newpassword123");
		await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));

		expect(await screen.findByText("Senha atualizada com sucesso.")).toBeInTheDocument();
		expect(changePassword).toHaveBeenCalledWith({
			currentPassword: "password123",
			newPassword: "newpassword123",
			revokeOtherSessions: true,
		});
	});

	it("should reject a new password shorter than eight characters", async () => {
		const user = userEvent.setup();
		render(<PasswordForm />);

		await user.type(screen.getByLabelText("Senha atual"), "password123");
		await user.type(screen.getByLabelText("Nova senha"), "short");
		await user.type(screen.getByLabelText("Confirmar nova senha"), "short");
		await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));

		expect(
			await screen.findByText("A nova senha deve ter pelo menos 8 caracteres."),
		).toBeInTheDocument();
		expect(changePassword).not.toHaveBeenCalled();
	});

	it("should explain when the current password is wrong", async () => {
		const user = userEvent.setup();
		changePassword.mockResolvedValue({
			data: null,
			error: { code: "INVALID_PASSWORD", message: "wrong" },
		});
		render(<PasswordForm />);

		await user.type(screen.getByLabelText("Senha atual"), "wrong-password");
		await user.type(screen.getByLabelText("Nova senha"), "newpassword123");
		await user.type(screen.getByLabelText("Confirmar nova senha"), "newpassword123");
		await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));

		expect(await screen.findByText("Senha atual incorreta.")).toBeInTheDocument();
		expect(screen.queryByText("Senha atualizada com sucesso.")).not.toBeInTheDocument();
	});

	it("should show the generic error for any other change failure", async () => {
		const user = userEvent.setup();
		changePassword.mockResolvedValue({
			data: null,
			error: { code: "INTERNAL_ERROR", message: "failed" },
		});
		render(<PasswordForm />);

		await user.type(screen.getByLabelText("Senha atual"), "password123");
		await user.type(screen.getByLabelText("Nova senha"), "newpassword123");
		await user.type(screen.getByLabelText("Confirmar nova senha"), "newpassword123");
		await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));

		expect(await screen.findByText("Não foi possível alterar a senha.")).toBeInTheDocument();
	});
});
