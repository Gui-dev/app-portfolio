import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EditorConflictDialog } from "./editor-conflict-dialog";

beforeEach(() => {
	Object.defineProperty(window.HTMLElement.prototype, "hasPointerCapture", {
		configurable: true,
		value: vi.fn(),
	});
	Object.defineProperty(window.HTMLElement.prototype, "releasePointerCapture", {
		configurable: true,
		value: vi.fn(),
	});
	Object.defineProperty(window.HTMLElement.prototype, "scrollIntoView", {
		configurable: true,
		value: vi.fn(),
	});
	Object.defineProperty(window, "ResizeObserver", {
		configurable: true,
		value: class ResizeObserver {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	});
});

describe("EditorConflictDialog", () => {
	it("should render the title, description and both actions when open", () => {
		render(<EditorConflictDialog onOverwrite={vi.fn()} onReload={vi.fn()} open />);

		expect(
			screen.getByRole("heading", { name: "Perfil alterado em outra sessão" }),
		).toBeInTheDocument();
		expect(
			screen.getByText(
				"Este perfil foi atualizado em outra aba ou dispositivo. Recarregue a versão do servidor ou sobrescreva com suas alterações.",
			),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Recarregar versão do servidor" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Sobrescrever com minhas alterações" }),
		).toBeInTheDocument();
	});

	it("should render nothing when closed", () => {
		const { container } = render(
			<EditorConflictDialog onOverwrite={vi.fn()} onReload={vi.fn()} open={false} />,
		);

		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(container).toBeEmptyDOMElement();
	});

	it("should call the matching callback exactly once per action", async () => {
		const user = userEvent.setup();
		const onReload = vi.fn();
		const onOverwrite = vi.fn();
		render(<EditorConflictDialog onOverwrite={onOverwrite} onReload={onReload} open />);

		await user.click(screen.getByRole("button", { name: "Recarregar versão do servidor" }));
		expect(onReload).toHaveBeenCalledTimes(1);
		expect(onOverwrite).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "Sobrescrever com minhas alterações" }));
		expect(onOverwrite).toHaveBeenCalledTimes(1);
		expect(onReload).toHaveBeenCalledTimes(1);
	});
});
