import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorHeader } from "./editor-header";

const { replace, refresh } = vi.hoisted(() => ({
	replace: vi.fn(),
	refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

afterEach(() => {
	if (originalClipboard) {
		Object.defineProperty(navigator, "clipboard", originalClipboard);
	} else {
		Reflect.deleteProperty(navigator, "clipboard");
	}
});

function renderHeader(
	props: Partial<{ isLight: boolean; isPublished: boolean; onToggleTheme: () => void }> = {},
) {
	return render(
		<EditorHeader
			isLight={false}
			isPublished
			onToggleTheme={() => {}}
			publicSlug="marina-souza"
			{...props}
		/>,
	);
}

describe("EditorHeader", () => {
	it("should render the brand and subtitle without the SSR + SEO pill", () => {
		renderHeader();

		expect(screen.getByText("FolioCraft")).toBeInTheDocument();
		expect(screen.getByText("Gerador de Portfólio & Currículo")).toBeInTheDocument();
		expect(screen.queryByText("SSR + SEO")).not.toBeInTheDocument();
	});

	it("should render the public URL for the given slug", () => {
		const { container } = renderHeader();

		expect(container).toHaveTextContent("localhost:3000/marina-souza");
	});

	it("should copy the public URL when the copy button is clicked", async () => {
		const user = userEvent.setup();
		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { writeText },
		});

		renderHeader();
		await user.click(screen.getByRole("button", { name: "Copiar link do portfólio" }));

		expect(writeText).toHaveBeenCalledWith("http://localhost:3000/marina-souza");
	});

	it("should disable copying and mark the link as a draft until published", () => {
		renderHeader({ isPublished: false });

		expect(screen.getByText("Rascunho")).toBeInTheDocument();
		const copyButton = screen.getByRole("button", { name: "Copiar link do portfólio" });
		expect(copyButton).toBeDisabled();
		expect(copyButton).toHaveAttribute("title", "Publique o portfólio para ativar o link");
	});

	it("should not throw when clipboard copy is unavailable or rejects", async () => {
		const user = userEvent.setup();
		const writeText = vi.fn().mockRejectedValue(new Error("denied"));
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { writeText },
		});

		renderHeader();
		await user.click(screen.getByRole("button", { name: "Copiar link do portfólio" }));

		expect(writeText).toHaveBeenCalledWith("http://localhost:3000/marina-souza");
		expect(screen.getByRole("button", { name: "Copiar link do portfólio" })).toBeEnabled();
	});

	it("should link to the account settings page", () => {
		renderHeader();

		const settingsLink = screen.getByRole("link", { name: "Configurações" });
		expect(settingsLink).toHaveAttribute("href", "/dashboard/settings");
	});

	it("should offer a logout action", () => {
		renderHeader();

		expect(screen.getByRole("button", { name: "Sair da conta" })).toBeInTheDocument();
	});

	it("should reflect the controlled theme and request a toggle", async () => {
		const user = userEvent.setup();
		const onToggleTheme = vi.fn();
		const { rerender } = renderHeader({ isLight: false, onToggleTheme });

		const themeButton = screen.getByRole("button", { name: "Alternar tema do editor" });
		expect(themeButton).toHaveAttribute("aria-pressed", "false");

		await user.click(themeButton);
		expect(onToggleTheme).toHaveBeenCalledTimes(1);

		rerender(
			<EditorHeader isLight isPublished onToggleTheme={onToggleTheme} publicSlug="marina-souza" />,
		);
		expect(themeButton).toHaveAttribute("aria-pressed", "true");
	});
});
