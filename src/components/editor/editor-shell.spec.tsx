import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { publishProfile, saveProfileDraft, unpublishProfile } from "@/app/dashboard/actions";
import type { ProfileWithRelations } from "@/lib/db/schema";
import { EditorShell } from "./editor-shell";

vi.mock("@/app/dashboard/actions", () => ({
	saveProfileDraft: vi.fn(async () => ({ ok: true, profile: makeProfile() })),
	publishProfile: vi.fn(async () => ({
		ok: true,
		profile: { ...makeProfile(), isPublished: true },
	})),
	unpublishProfile: vi.fn(async () => ({ ok: true, profile: makeProfile() })),
}));

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

const saveProfileDraftMock = vi.mocked(saveProfileDraft);
const publishProfileMock = vi.mocked(publishProfile);
const unpublishProfileMock = vi.mocked(unpublishProfile);

beforeEach(() => {
	window.localStorage.clear();
	saveProfileDraftMock.mockReset();
	saveProfileDraftMock.mockImplementation(async () => ({ ok: true, profile: makeProfile() }));
	publishProfileMock.mockReset();
	publishProfileMock.mockImplementation(async () => ({
		ok: true,
		profile: makeProfile({ isPublished: true, revision: 1 }),
	}));
	unpublishProfileMock.mockReset();
	unpublishProfileMock.mockImplementation(async () => ({
		ok: true,
		profile: makeProfile({ revision: 1 }),
	}));
});

function mockRevisionConflict(profile: ProfileWithRelations) {
	saveProfileDraftMock.mockImplementation(async () => ({
		ok: false,
		error: "O perfil foi alterado em outra sessão.",
		conflict: { profile },
	}));
}

function makeProfile(overrides: Partial<ProfileWithRelations> = {}): ProfileWithRelations {
	return {
		id: "profile-1",
		userId: "user-1",
		slug: "lucas-almeida",
		fullName: "Lucas Almeida",
		headline: "Engenheiro de Software",
		bio: "Bio",
		location: "SP",
		contactEmail: "lucas@example.com",
		githubUrl: "https://github.com/lucas",
		linkedinUrl: "https://linkedin.com/in/lucas",
		monogramStyle: "gradient",
		template: "modern",
		colorMode: "dark",
		revision: 0,
		isPublished: false,
		publishedAt: null,
		createdAt: new Date(),
		updatedAt: new Date(),
		experiences: [],
		projects: [],
		skills: [],
		...overrides,
	};
}

describe("EditorShell", () => {
	it("should render the editor header and the tab menu", () => {
		const { container } = render(<EditorShell profile={makeProfile()} />);

		expect(screen.getByText("FolioCraft")).toBeInTheDocument();
		expect(container).toHaveTextContent("localhost:3000/lucas-almeida");
		expect(screen.getByRole("navigation", { name: "Navegação do editor" })).toBeInTheDocument();
		expect(screen.getByRole("tablist", { name: "Seções do editor" })).toBeInTheDocument();
		expect(screen.getAllByRole("tab")).toHaveLength(5);
		expect(screen.getAllByRole("main")).toHaveLength(1);
		expect(screen.getByRole("main", { name: "Área do editor" })).toBeInTheDocument();
		expect(screen.getByRole("complementary", { name: "Prévia do portfólio" })).toBeInTheDocument();
	});

	it("should render the action bar with the publish button", () => {
		render(<EditorShell profile={makeProfile()} />);

		expect(
			screen.getByRole("contentinfo", { name: "Barra de ações do editor" }),
		).toBeInTheDocument();
		expect(screen.getByRole("contentinfo", { name: "Rodapé do portfólio" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Salvar e Publicar" })).toBeInTheDocument();
	});

	it("should render the profile form in the Perfil tab", () => {
		render(<EditorShell profile={makeProfile()} />);

		expect(screen.getByLabelText("Nome Completo")).toHaveValue("Lucas Almeida");
	});

	it("should show only the active tab panel", () => {
		render(<EditorShell profile={makeProfile()} />);

		expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
		expect(screen.getByLabelText("Nome Completo")).toBeVisible();
		for (const label of ["Experiência", "Projetos", "Skills", "Aparência"]) {
			expect(screen.queryByRole("heading", { name: label })).not.toBeInTheDocument();
		}
	});

	it("should render the experience form in the Experiência tab", async () => {
		const user = userEvent.setup();
		render(<EditorShell profile={makeProfile()} />);

		await user.click(screen.getByRole("tab", { name: "Experiência" }));

		expect(
			screen.getByRole("heading", { name: "Experiência & Vivência Prática" }),
		).toBeInTheDocument();
	});

	it("should render the projects form in the Projetos tab", async () => {
		const user = userEvent.setup();
		render(<EditorShell profile={makeProfile()} />);

		await user.click(screen.getByRole("tab", { name: "Projetos" }));

		expect(screen.getByRole("heading", { name: "Projetos em Destaque" })).toBeInTheDocument();
	});

	it("should render the skills form in the Skills tab", async () => {
		const user = userEvent.setup();
		render(<EditorShell profile={makeProfile()} />);

		await user.click(screen.getByRole("tab", { name: "Skills" }));

		expect(screen.getByRole("heading", { name: "Stack & Habilidades" })).toBeInTheDocument();
		expect(screen.getByLabelText("Nova habilidade")).toBeInTheDocument();
	});

	it("should render the appearance form in the Aparência tab", async () => {
		const user = userEvent.setup();
		render(<EditorShell profile={makeProfile()} />);

		await user.click(screen.getByRole("tab", { name: "Aparência" }));

		expect(
			screen.getByRole("heading", { name: "Personalização Visual do Portfólio" }),
		).toBeInTheDocument();
	});

	it("should switch the panel when another tab is clicked", async () => {
		const user = userEvent.setup();
		render(<EditorShell profile={makeProfile()} />);

		await user.click(screen.getByRole("tab", { name: "Experiência" }));

		expect(screen.getByRole("tab", { name: "Experiência" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(screen.getByRole("tab", { name: "Perfil" })).toHaveAttribute("aria-selected", "false");
		expect(screen.queryByLabelText("Nome Completo")).not.toBeInTheDocument();
	});

	it("should keep keyboard selection and panel in sync", async () => {
		const user = userEvent.setup();
		render(<EditorShell profile={makeProfile()} />);

		screen.getByRole("tab", { name: "Perfil" }).focus();
		await user.keyboard("{ArrowRight}");

		expect(screen.getByRole("tab", { name: "Experiência" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(screen.queryByLabelText("Nome Completo")).not.toBeInTheDocument();
	});

	it("should update the live preview when the name changes", async () => {
		const user = userEvent.setup();
		render(<EditorShell profile={makeProfile()} />);

		const nameInput = screen.getByLabelText("Nome Completo");
		await user.clear(nameInput);
		await user.type(nameInput, "Maria Silva");

		expect(screen.getByRole("heading", { name: "Maria Silva" })).toBeInTheDocument();
	});

	it("should render the mobile Edit/Preview toggle and switch the workspace view", async () => {
		const user = userEvent.setup();
		const { container } = render(<EditorShell profile={makeProfile()} />);
		const workspace = container.querySelector("[data-mobile-view]");
		const editButton = screen.getByRole("button", { name: "Editar" });
		const previewButton = screen.getByRole("button", { name: "Prévia" });

		expect(editButton).toHaveAttribute("aria-pressed", "true");
		expect(previewButton).toHaveAttribute("aria-pressed", "false");
		expect(workspace).toHaveAttribute("data-mobile-view", "edit");

		await user.click(previewButton);

		expect(editButton).toHaveAttribute("aria-pressed", "false");
		expect(previewButton).toHaveAttribute("aria-pressed", "true");
		expect(workspace).toHaveAttribute("data-mobile-view", "preview");
		expect(screen.getByRole("complementary", { name: "Prévia do portfólio" })).toBeInTheDocument();
	});

	it("should keep the selected template when the profile form changes", async () => {
		const user = userEvent.setup();
		render(<EditorShell profile={makeProfile()} />);

		await user.click(screen.getByRole("tab", { name: "Aparência" }));
		await user.click(screen.getByRole("radio", { name: /Developer/ }));
		await user.click(screen.getByRole("tab", { name: "Perfil" }));

		const nameInput = screen.getByLabelText("Nome Completo");
		await user.clear(nameInput);
		await user.type(nameInput, "Maria");

		const preview = screen.getByRole("heading", { name: "Maria" }).closest("article");
		expect(preview).toHaveAttribute("data-template", "developer");
	});

	it("should keep the profile values typed before switching tabs", async () => {
		const user = userEvent.setup();
		render(<EditorShell profile={makeProfile()} />);

		const headline = screen.getByLabelText("Cargo / Headline");
		await user.clear(headline);
		await user.type(headline, "Engenheira de Plataforma");

		await user.click(screen.getByRole("tab", { name: "Aparência" }));
		await user.click(screen.getByRole("tab", { name: "Perfil" }));

		expect(screen.getByLabelText("Cargo / Headline")).toHaveValue("Engenheira de Plataforma");
	});

	it("should not change the preview when the editor theme is toggled", async () => {
		const user = userEvent.setup();
		const { container } = render(<EditorShell profile={makeProfile()} />);
		const preview = container.querySelector("[data-template]");

		await user.click(screen.getByRole("button", { name: "Alternar tema do editor" }));

		expect(preview).toHaveAttribute("data-mode", "dark");
	});

	it("should theme the editor ui without changing the preview", async () => {
		const user = userEvent.setup();
		const { container } = render(<EditorShell profile={makeProfile()} />);
		const shell = container.firstElementChild;

		expect(shell).toHaveAttribute("data-ui-theme", "dark");

		await user.click(screen.getByRole("button", { name: "Alternar tema do editor" }));

		expect(shell).toHaveAttribute("data-ui-theme", "light");
		expect(container.querySelector("[data-template]")).toHaveAttribute("data-mode", "dark");

		await user.click(screen.getByRole("button", { name: "Alternar tema do editor" }));

		expect(shell).toHaveAttribute("data-ui-theme", "dark");
	});

	it("should persist and restore the editor ui theme", async () => {
		const user = userEvent.setup();
		const first = render(<EditorShell profile={makeProfile()} />);

		await user.click(screen.getByRole("button", { name: "Alternar tema do editor" }));
		expect(window.localStorage.getItem("foliocraft:ui-theme")).toBe("light");

		first.unmount();
		const second = render(<EditorShell profile={makeProfile()} />);

		await waitFor(() =>
			expect(second.container.firstElementChild).toHaveAttribute("data-ui-theme", "light"),
		);
	});

	it("should send the current revision with the autosaved draft", async () => {
		const user = userEvent.setup();
		render(<EditorShell profile={makeProfile({ revision: 3 })} />);

		const headline = screen.getByLabelText("Cargo / Headline");
		await user.clear(headline);
		await user.type(headline, "Arquiteta de Software");

		await waitFor(
			() =>
				expect(saveProfileDraftMock).toHaveBeenCalledWith(
					expect.objectContaining({ headline: "Arquiteta de Software" }),
					3,
				),
			{ timeout: 3000 },
		);
	});

	it("should open the conflict dialog when the save reports a conflict", async () => {
		const user = userEvent.setup();
		mockRevisionConflict(makeProfile({ revision: 5, fullName: "Servidor" }));
		render(<EditorShell profile={makeProfile({ revision: 3 })} />);

		await user.type(screen.getByLabelText("Cargo / Headline"), " remoto");

		expect(await screen.findByRole("dialog", {}, { timeout: 3000 })).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "Perfil alterado em outra sessão" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Recarregar versão do servidor" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Sobrescrever com minhas alterações" }),
		).toBeInTheDocument();
	});

	it("should adopt the server draft when reloading after a conflict", async () => {
		const user = userEvent.setup();
		mockRevisionConflict(makeProfile({ revision: 5, fullName: "Servidor" }));
		render(<EditorShell profile={makeProfile({ revision: 3 })} />);

		const nameInput = screen.getByLabelText("Nome Completo");
		await user.clear(nameInput);
		await user.type(nameInput, "Local");

		await screen.findByRole("dialog", {}, { timeout: 3000 });
		await user.click(screen.getByRole("button", { name: "Recarregar versão do servidor" }));

		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
		expect(screen.getByLabelText("Nome Completo")).toHaveValue("Servidor");
	});

	it("should overwrite with the local draft using the conflict revision", async () => {
		const user = userEvent.setup();
		saveProfileDraftMock.mockImplementationOnce(async () => ({
			ok: false,
			error: "O perfil foi alterado em outra sessão.",
			conflict: { profile: makeProfile({ revision: 5, fullName: "Servidor" }) },
		}));
		render(<EditorShell profile={makeProfile({ revision: 3 })} />);

		const nameInput = screen.getByLabelText("Nome Completo");
		await user.clear(nameInput);
		await user.type(nameInput, "Local");

		await screen.findByRole("dialog", {}, { timeout: 3000 });

		saveProfileDraftMock.mockImplementation(async () => ({
			ok: true,
			profile: makeProfile({ revision: 6, fullName: "Local" }),
		}));

		await user.click(screen.getByRole("button", { name: "Sobrescrever com minhas alterações" }));

		await waitFor(() => expect(saveProfileDraftMock).toHaveBeenCalledTimes(2), {
			timeout: 3000,
		});
		const secondCall = saveProfileDraftMock.mock.calls[1];
		expect(secondCall[1]).toBe(5);
		expect(secondCall[0]).toMatchObject({ fullName: "Local" });
		expect(screen.getByLabelText("Nome Completo")).toHaveValue("Local");
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("should publish a draft and adopt the published result", async () => {
		const user = userEvent.setup();
		publishProfileMock.mockResolvedValue({
			ok: true,
			profile: makeProfile({ isPublished: true, revision: 1, headline: "Publicado" }),
		});
		render(<EditorShell profile={makeProfile({ revision: 0 })} />);

		expect(screen.queryByRole("link", { name: "Exportar PDF" })).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Salvar e Publicar" }));

		await waitFor(() => expect(publishProfileMock).toHaveBeenCalledTimes(1));
		expect(saveProfileDraftMock).toHaveBeenCalledWith(
			expect.objectContaining({ slug: "lucas-almeida" }),
			0,
		);
		expect(screen.getByRole("button", { name: "Despublicar" })).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Atualizar publicação" })).not.toBeInTheDocument();
		expect(screen.getByLabelText("Cargo / Headline")).toHaveValue("Publicado");
		const pdf = screen.getByRole("link", { name: "Exportar PDF" });
		expect(pdf).toHaveAttribute("href", "/api/pdf/lucas-almeida");
		expect(screen.getByRole("link", { name: "Baixar PDF" })).toHaveAttribute(
			"href",
			"/api/pdf/lucas-almeida",
		);
		expect(screen.getByText("Rascunho pronto")).toBeInTheDocument();
	});

	it("should unpublish a published profile", async () => {
		const user = userEvent.setup();
		saveProfileDraftMock.mockImplementation(async () => ({
			ok: true,
			profile: makeProfile({ isPublished: true, revision: 1 }),
		}));
		unpublishProfileMock.mockResolvedValue({
			ok: true,
			profile: makeProfile({ isPublished: false, revision: 2 }),
		});
		render(<EditorShell profile={makeProfile({ isPublished: true, revision: 0 })} />);

		await user.click(screen.getByRole("button", { name: "Despublicar" }));

		await waitFor(() => expect(unpublishProfileMock).toHaveBeenCalledTimes(1));
		expect(publishProfileMock).not.toHaveBeenCalled();
		expect(screen.getByRole("button", { name: "Salvar e Publicar" })).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "Exportar PDF" })).not.toBeInTheDocument();
	});

	it("should show a field error returned while publishing", async () => {
		const user = userEvent.setup();
		publishProfileMock.mockResolvedValue({
			ok: false,
			fieldErrors: { fullName: "Informe seu nome completo." },
		});
		render(<EditorShell profile={makeProfile()} />);

		await user.click(screen.getByRole("button", { name: "Salvar e Publicar" }));

		expect(await screen.findByText("Informe seu nome completo.")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Salvar e Publicar" })).toBeInTheDocument();
	});

	it("should not publish when the pre-publish save reports field errors", async () => {
		const user = userEvent.setup();
		saveProfileDraftMock.mockResolvedValue({
			ok: false,
			fieldErrors: { slug: "Este slug já está em uso." },
		});
		render(<EditorShell profile={makeProfile()} />);

		await user.click(screen.getByRole("button", { name: "Salvar e Publicar" }));

		expect(await screen.findByText("Este slug já está em uso.")).toBeInTheDocument();
		expect(publishProfileMock).not.toHaveBeenCalled();
	});

	it("should open the conflict dialog when publishing hits a conflict", async () => {
		const user = userEvent.setup();
		saveProfileDraftMock.mockResolvedValue({
			ok: false,
			error: "O perfil foi alterado em outra sessão.",
			conflict: { profile: makeProfile({ revision: 5, fullName: "Servidor" }) },
		});
		render(<EditorShell profile={makeProfile()} />);

		await user.click(screen.getByRole("button", { name: "Salvar e Publicar" }));

		expect(await screen.findByRole("dialog")).toBeInTheDocument();
		expect(publishProfileMock).not.toHaveBeenCalled();
	});

	it("should resume publishing after overwriting a publish pre-save conflict", async () => {
		const user = userEvent.setup();
		saveProfileDraftMock
			.mockResolvedValueOnce({
				ok: false,
				error: "O perfil foi alterado em outra sessão.",
				conflict: { profile: makeProfile({ revision: 5, fullName: "Servidor" }) },
			})
			.mockResolvedValueOnce({ ok: true, profile: makeProfile({ revision: 6 }) });
		publishProfileMock.mockResolvedValue({
			ok: true,
			profile: makeProfile({ isPublished: true, revision: 7, headline: "Publicado" }),
		});
		render(<EditorShell profile={makeProfile({ revision: 3 })} />);

		const nameInput = screen.getByLabelText("Nome Completo");
		await user.clear(nameInput);
		await user.type(nameInput, "Local");
		await user.click(screen.getByRole("button", { name: "Salvar e Publicar" }));

		await screen.findByRole("dialog");
		await user.click(screen.getByRole("button", { name: "Sobrescrever com minhas alterações" }));

		await waitFor(() => expect(publishProfileMock).toHaveBeenCalledTimes(1));
		expect(saveProfileDraftMock).toHaveBeenLastCalledWith(
			expect.objectContaining({ fullName: "Local" }),
			5,
		);
		expect(screen.getByRole("button", { name: "Despublicar" })).toBeInTheDocument();
	});

	it("should wait for an in-flight autosave before publishing", async () => {
		const user = userEvent.setup();
		let resolveSave: ((value: { ok: true; profile: ProfileWithRelations }) => void) | undefined;
		saveProfileDraftMock.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					resolveSave = resolve as (value: { ok: true; profile: ProfileWithRelations }) => void;
				}),
		);
		saveProfileDraftMock.mockResolvedValue({ ok: true, profile: makeProfile({ revision: 1 }) });
		publishProfileMock.mockResolvedValue({
			ok: true,
			profile: makeProfile({ isPublished: true, revision: 2 }),
		});
		render(<EditorShell profile={makeProfile({ revision: 0 })} />);

		await user.type(screen.getByLabelText("Cargo / Headline"), " novo");
		await waitFor(() => expect(saveProfileDraftMock).toHaveBeenCalledTimes(1));

		await user.click(screen.getByRole("button", { name: "Salvar e Publicar" }));
		// while autosave is unresolved, publish must not start
		expect(publishProfileMock).not.toHaveBeenCalled();

		resolveSave?.({ ok: true, profile: makeProfile({ revision: 1 }) });
		await waitFor(() => expect(publishProfileMock).toHaveBeenCalledTimes(1));
		// The flushed autosave already persisted the draft; publish must not save it again.
		expect(saveProfileDraftMock).toHaveBeenCalledTimes(1);
	});

	it("should report an autosave error and disable the PDF export", async () => {
		const user = userEvent.setup();
		saveProfileDraftMock.mockResolvedValue({
			ok: false,
			fieldErrors: { headline: "Máximo de 160 caracteres." },
		});
		render(<EditorShell profile={makeProfile({ isPublished: true })} />);

		await user.type(screen.getByLabelText("Cargo / Headline"), " x");

		expect(
			await screen.findByText("Máximo de 160 caracteres.", {}, { timeout: 3000 }),
		).toBeInTheDocument();
		expect(
			await screen.findByText("Erro ao salvar rascunho", {}, { timeout: 3000 }),
		).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "Exportar PDF" })).not.toBeInTheDocument();
	});

	it("should hide the PDF export while the draft has unsaved changes", async () => {
		const user = userEvent.setup();
		saveProfileDraftMock.mockImplementation(async () => ({
			ok: true,
			profile: makeProfile({ isPublished: true, revision: 1 }),
		}));
		render(<EditorShell profile={makeProfile({ isPublished: true })} />);

		expect(screen.getByRole("link", { name: "Exportar PDF" })).toHaveAttribute(
			"href",
			"/api/pdf/lucas-almeida",
		);

		await user.type(screen.getByLabelText("Cargo / Headline"), " remoto");

		await waitFor(() =>
			expect(screen.queryByRole("link", { name: "Exportar PDF" })).not.toBeInTheDocument(),
		);
		expect(screen.getByText("Alterações não salvas")).toBeInTheDocument();

		await waitFor(
			() => expect(screen.getByRole("link", { name: "Exportar PDF" })).toBeInTheDocument(),
			{ timeout: 3000 },
		);
	});

	it("should not offer the PDF export for a published profile without a slug", () => {
		render(<EditorShell profile={makeProfile({ isPublished: true, slug: null })} />);

		expect(screen.queryByRole("link", { name: "Exportar PDF" })).not.toBeInTheDocument();
	});

	it("should switch back to the editor view on mobile", async () => {
		const user = userEvent.setup();
		const { container } = render(<EditorShell profile={makeProfile()} />);
		const workspace = container.querySelector("[data-mobile-view]");

		await user.click(screen.getByRole("button", { name: "Prévia" }));
		expect(workspace).toHaveAttribute("data-mobile-view", "preview");

		await user.click(screen.getByRole("button", { name: "Editar" }));
		expect(workspace).toHaveAttribute("data-mobile-view", "edit");
		expect(screen.getByRole("button", { name: "Editar" })).toHaveAttribute("aria-pressed", "true");
	});

	it("should toggle the preview color mode from the preview toolbar", async () => {
		const user = userEvent.setup();
		const { container } = render(<EditorShell profile={makeProfile()} />);
		const preview = container.querySelector("[data-template]");

		expect(preview).toHaveAttribute("data-mode", "dark");

		await user.click(screen.getByRole("button", { name: "Tema da prévia: Escuro — alternar" }));

		expect(preview).toHaveAttribute("data-mode", "light");
	});
});
