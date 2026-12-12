import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LogoutButton } from "./logout-button";

const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }));
const { replace, refresh } = vi.hoisted(() => ({
	replace: vi.fn(),
	refresh: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({ authClient: { signOut } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));

beforeEach(() => {
	signOut.mockReset();
	replace.mockReset();
	refresh.mockReset();
	signOut.mockResolvedValue({ data: { success: true }, error: null });
});

describe("LogoutButton", () => {
	it("should sign out and redirect to the login page", async () => {
		const user = userEvent.setup();
		render(<LogoutButton />);

		await user.click(screen.getByRole("button", { name: "Sair da conta" }));

		expect(signOut).toHaveBeenCalledTimes(1);
		await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
		expect(refresh).toHaveBeenCalled();
	});

	it("should surface an error and stay put when sign out fails", async () => {
		const user = userEvent.setup();
		signOut.mockResolvedValue({ data: null, error: { message: "network" } });
		render(<LogoutButton />);

		await user.click(screen.getByRole("button", { name: "Sair da conta" }));

		expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível sair");
		expect(replace).not.toHaveBeenCalled();
	});

	it("should render an icon-only action with an accessible name", () => {
		render(<LogoutButton iconOnly />);

		expect(screen.getByRole("button", { name: "Sair da conta" })).toBeInTheDocument();
	});
});
