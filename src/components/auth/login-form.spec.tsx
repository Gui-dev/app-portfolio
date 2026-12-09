import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "./login-form";

const { push, refresh } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
const { signIn } = vi.hoisted(() => ({
	signIn: { email: vi.fn(), social: vi.fn() },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/lib/auth-client", () => ({ authClient: { signIn } }));

describe("LoginForm", () => {
	beforeEach(() => {
		push.mockReset();
		refresh.mockReset();
		signIn.email.mockReset();
		signIn.social.mockReset();
		signIn.email.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
		signIn.social.mockResolvedValue({ data: { redirect: true }, error: null });
	});

	it("should show a field error for an invalid email", async () => {
		const user = userEvent.setup();
		render(<LoginForm githubEnabled={false} />);

		const email = screen.getByLabelText("E-mail");
		await user.type(email, "not-an-email");
		await user.type(screen.getByLabelText("Senha"), "password123");
		await user.click(screen.getByRole("button", { name: "Entrar" }));

		expect(await screen.findByRole("alert")).toHaveTextContent("Informe um e-mail válido.");
		expect(email).toHaveAttribute("aria-invalid", "true");
		expect(email).toHaveAccessibleDescription("Informe um e-mail válido.");
		expect(signIn.email).not.toHaveBeenCalled();
	});

	it("should show a field error for an empty password", async () => {
		const user = userEvent.setup();
		render(<LoginForm githubEnabled={false} />);

		await user.type(screen.getByLabelText("E-mail"), "marina@example.com");
		const password = screen.getByLabelText("Senha");
		await user.click(screen.getByRole("button", { name: "Entrar" }));

		expect(await screen.findByRole("alert")).toHaveTextContent("Informe sua senha.");
		expect(password).toHaveAttribute("aria-invalid", "true");
		expect(password).toHaveAccessibleDescription("Informe sua senha.");
		expect(signIn.email).not.toHaveBeenCalled();
	});

	it("should ask the user to confirm the email when it is not verified", async () => {
		const user = userEvent.setup();
		signIn.email.mockResolvedValue({
			data: null,
			error: { code: "EMAIL_NOT_VERIFIED", message: "not verified" },
		});
		render(<LoginForm githubEnabled={false} />);

		await user.type(screen.getByLabelText("E-mail"), "marina@example.com");
		await user.type(screen.getByLabelText("Senha"), "password123");
		await user.click(screen.getByRole("button", { name: "Entrar" }));

		expect(await screen.findByText("Confirme seu e-mail antes de entrar.")).toBeInTheDocument();
		expect(push).not.toHaveBeenCalled();
	});

	it("should show the generic message for invalid credentials", async () => {
		const user = userEvent.setup();
		signIn.email.mockResolvedValue({
			data: null,
			error: { code: "INVALID_EMAIL_OR_PASSWORD", message: "invalid" },
		});
		render(<LoginForm githubEnabled={false} />);

		await user.type(screen.getByLabelText("E-mail"), "marina@example.com");
		await user.type(screen.getByLabelText("Senha"), "wrong-password");
		await user.click(screen.getByRole("button", { name: "Entrar" }));

		expect(await screen.findByText("E-mail ou senha inválidos.")).toBeInTheDocument();
		expect(signIn.email).toHaveBeenCalledWith({
			email: "marina@example.com",
			password: "wrong-password",
		});
		expect(push).not.toHaveBeenCalled();
	});

	it("should route to the dashboard after a successful sign in", async () => {
		const user = userEvent.setup();
		render(<LoginForm githubEnabled={false} />);

		await user.type(screen.getByLabelText("E-mail"), "marina@example.com");
		await user.type(screen.getByLabelText("Senha"), "password123");
		await user.click(screen.getByRole("button", { name: "Entrar" }));

		expect(signIn.email).toHaveBeenCalledWith({
			email: "marina@example.com",
			password: "password123",
		});
		expect(push).toHaveBeenCalledWith("/dashboard");
		expect(refresh).toHaveBeenCalled();
	});

	it("should start the GitHub flow when the provider is enabled", async () => {
		const user = userEvent.setup();
		render(<LoginForm githubEnabled />);

		await user.click(screen.getByRole("button", { name: "Continuar com GitHub" }));

		expect(signIn.social).toHaveBeenCalledWith({
			provider: "github",
			callbackURL: "/dashboard",
		});
	});

	it("should hide the GitHub button when the provider is disabled", () => {
		render(<LoginForm githubEnabled={false} />);

		expect(screen.queryByRole("button", { name: "Continuar com GitHub" })).not.toBeInTheDocument();
	});
});
