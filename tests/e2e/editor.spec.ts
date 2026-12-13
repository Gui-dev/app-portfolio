import { expect, test } from "@playwright/test";
import { deleteUsers } from "./helpers/db";
import { waitForEmail } from "./helpers/mailpit";
import { uniqueEmail } from "./helpers/users";

const createdEmails: string[] = [];

test.afterEach(async () => {
	await deleteUsers(createdEmails);
});

async function signUpAndVerify(
	page: import("@playwright/test").Page,
	email: string,
	password: string,
) {
	await page.goto("/signup");
	await page.getByLabel("Nome").fill("Usuário Teste");
	await page.getByLabel("E-mail").fill(email);
	await page.getByLabel("Senha", { exact: true }).fill(password);
	await page.getByLabel("Confirmar senha").fill(password);
	await page.getByRole("button", { name: "Criar conta" }).click();
	await expect(page.getByRole("heading", { name: "Verifique seu email" })).toBeVisible();

	const verificationUrl = await waitForEmail({
		to: email,
		subjectContains: "Confirme seu email",
	});
	await page.goto(verificationUrl);
	await page.waitForURL((url) => !url.pathname.includes("/api/auth/verify-email"), {
		timeout: 10_000,
	});
}

async function login(page: import("@playwright/test").Page, email: string, password: string) {
	await page.goto("/login");
	await page.getByLabel("E-mail").fill(email);
	await page.getByLabel("Senha").fill(password);
	await page.getByRole("button", { name: "Entrar" }).click();
	await expect(page).toHaveURL(/\/dashboard/);
}

test("should persist the headline after reload", async ({ page }) => {
	const email = uniqueEmail("editor");
	createdEmails.push(email);
	const password = "password123";

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	const headline = page.getByLabel("Cargo / Headline");
	await expect(headline).toBeVisible();
	await headline.fill("Engenheira de Software Fullstack");
	await expect(page.getByText("Rascunho sincronizado")).toBeVisible();

	await page.reload();
	await expect(page.getByLabel("Cargo / Headline")).toHaveValue("Engenheira de Software Fullstack");
});

test("should keep added experience after reload", async ({ page }) => {
	const email = uniqueEmail("editor-exp");
	createdEmails.push(email);
	const password = "password123";

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	await page.getByRole("tab", { name: "Experiência" }).click();
	await page.getByRole("button", { name: "Adicionar" }).click();
	const card = page.getByRole("article", { name: "Experiência #01" });
	await card.getByLabel("Cargo ou Papel Exercido").fill("Desenvolvedor Front-end");
	await card.getByLabel("Empresa, Projeto ou Instituição").fill("Startup X");
	await card.getByLabel("Período").fill("2024 — Atual");
	await card
		.getByLabel("Entregas e Resultados (Foque no impacto técnico)")
		.fill("Construí interfaces acessíveis.");
	await expect(page.getByText("Rascunho sincronizado")).toBeVisible();

	await page.reload();
	await page.getByRole("tab", { name: "Experiência" }).click();
	const reloaded = page.getByRole("article", { name: "Experiência #01" });
	await expect(reloaded.getByLabel("Cargo ou Papel Exercido")).toHaveValue(
		"Desenvolvedor Front-end",
	);
	await expect(reloaded.getByLabel("Empresa, Projeto ou Instituição")).toHaveValue("Startup X");
});

test("should load beginner samples and keep after reload", async ({ page }) => {
	const email = uniqueEmail("editor-samples");
	createdEmails.push(email);
	const password = "password123";

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	await page.getByRole("tab", { name: "Experiência" }).click();
	await page.getByRole("button", { name: "✨ Carregar Perfil Primeiro Emprego" }).click();
	await expect(page.getByRole("article", { name: "Experiência #01" })).toBeVisible();
	await expect(page.getByRole("article", { name: "Experiência #02" })).toBeVisible();
	await expect(page.getByRole("article", { name: "Experiência #03" })).toBeVisible();
	await expect(page.getByText("Rascunho sincronizado")).toBeVisible();

	await page.reload();
	await page.getByRole("tab", { name: "Experiência" }).click();
	await expect(page.getByRole("article", { name: "Experiência #01" })).toBeVisible();
	await expect(page.getByRole("article", { name: "Experiência #02" })).toBeVisible();
	await expect(page.getByRole("article", { name: "Experiência #03" })).toBeVisible();
	await expect(
		page.getByRole("article", { name: "Experiência #01" }).getByLabel("Tipo da experiência 1"),
	).toHaveValue("freelance");
});

test("should reorder experiences and keep new order after reload", async ({ page }) => {
	const email = uniqueEmail("editor-order");
	createdEmails.push(email);
	const password = "password123";

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	await page.getByRole("tab", { name: "Experiência" }).click();
	await page.getByRole("button", { name: "Adicionar" }).click();
	await page.getByRole("button", { name: "Adicionar" }).click();

	const first = page.getByRole("article", { name: "Experiência #01" });
	await first.getByLabel("Cargo ou Papel Exercido").fill("Primeiro");
	await first.getByLabel("Empresa, Projeto ou Instituição").fill("Empresa A");
	await first.getByLabel("Período").fill("2023");
	await first.getByLabel("Entregas e Resultados (Foque no impacto técnico)").fill("Desc A");

	const second = page.getByRole("article", { name: "Experiência #02" });
	await second.getByLabel("Cargo ou Papel Exercido").fill("Segundo");
	await second.getByLabel("Empresa, Projeto ou Instituição").fill("Empresa B");
	await second.getByLabel("Período").fill("2024");
	await second.getByLabel("Entregas e Resultados (Foque no impacto técnico)").fill("Desc B");

	await page.getByRole("button", { name: "Mover Experiência #02 para cima" }).click();
	await expect(
		page.getByRole("article", { name: "Experiência #01" }).getByLabel("Cargo ou Papel Exercido"),
	).toHaveValue("Segundo");
	await expect(page.getByText("Rascunho sincronizado")).toBeVisible();

	await page.reload();
	await page.getByRole("tab", { name: "Experiência" }).click();
	await expect(
		page.getByRole("article", { name: "Experiência #01" }).getByLabel("Cargo ou Papel Exercido"),
	).toHaveValue("Segundo");
	await expect(
		page.getByRole("article", { name: "Experiência #02" }).getByLabel("Cargo ou Papel Exercido"),
	).toHaveValue("Primeiro");
});

test("should change the template and persist it after reload", async ({ page }) => {
	const email = uniqueEmail("editor-template");
	createdEmails.push(email);
	const password = "password123";

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	await page.getByRole("tab", { name: "Aparência" }).click();
	await page.getByText("Developer", { exact: true }).click();

	const preview = page.locator("[data-template]").first();
	await expect(preview).toHaveAttribute("data-template", "developer");
	await expect(preview).toHaveCSS("--accent", "#10B981");
	await expect(page.getByText("Rascunho sincronizado")).toBeVisible();

	await page.reload();
	await page.getByRole("tab", { name: "Aparência" }).click();

	await expect(page.getByRole("radio", { name: /Developer/ })).toBeChecked();
	await expect(page.locator("[data-template]").first()).toHaveAttribute(
		"data-template",
		"developer",
	);
});

test("should switch the preview to light mode and persist it", async ({ page }) => {
	const email = uniqueEmail("editor-preview-theme");
	createdEmails.push(email);
	const password = "password123";

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	await page.getByRole("button", { name: /Tema da prévia/ }).click();

	const preview = page.locator("[data-mode]").first();
	await expect(preview).toHaveAttribute("data-mode", "light");
	await expect(page.getByText("Rascunho sincronizado")).toBeVisible();

	await page.reload();

	await expect(page.locator("[data-mode]").first()).toHaveAttribute("data-mode", "light");
	await expect(page.getByRole("button", { name: /Tema da prévia/ })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
});

test("should reload the server version when the profile changed in another session", async ({
	page,
}) => {
	const email = uniqueEmail("editor-conflict-reload");
	createdEmails.push(email);
	const password = "password123";

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	const second = await page.context().newPage();
	await second.goto("/dashboard");
	const headlineA = page.getByLabel("Cargo / Headline");
	const headlineB = second.getByLabel("Cargo / Headline");
	await expect(headlineB).toBeVisible();

	await headlineA.fill("Versão da sessão A");
	await expect(page.getByText("Rascunho sincronizado")).toBeVisible({ timeout: 10_000 });

	await headlineB.fill("Versão da sessão B");
	const conflictDialog = second.getByRole("dialog");
	await expect(conflictDialog).toBeVisible({ timeout: 10_000 });
	await expect(
		conflictDialog.getByRole("heading", { name: "Perfil alterado em outra sessão" }),
	).toBeVisible();

	await second.getByRole("button", { name: "Recarregar versão do servidor" }).click();

	await expect(conflictDialog).toBeHidden({ timeout: 10_000 });
	await expect(headlineB).toHaveValue("Versão da sessão A", { timeout: 10_000 });

	await second.close();
});

test("should overwrite the server version with the local draft after a conflict", async ({
	page,
}) => {
	const email = uniqueEmail("editor-conflict-overwrite");
	createdEmails.push(email);
	const password = "password123";

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	const second = await page.context().newPage();
	await second.goto("/dashboard");
	const headlineA = page.getByLabel("Cargo / Headline");
	const headlineB = second.getByLabel("Cargo / Headline");
	await expect(headlineB).toBeVisible();

	await headlineA.fill("Versão da sessão A");
	await expect(page.getByText("Rascunho sincronizado")).toBeVisible({ timeout: 10_000 });

	await headlineB.fill("Versão da sessão B");
	await expect(second.getByRole("dialog")).toBeVisible({ timeout: 10_000 });

	await second.getByRole("button", { name: "Sobrescrever com minhas alterações" }).click();

	await expect(second.getByText("Rascunho sincronizado")).toBeVisible({ timeout: 10_000 });
	await expect(headlineB).toHaveValue("Versão da sessão B");

	await second.reload();
	await expect(second.getByLabel("Cargo / Headline")).toHaveValue("Versão da sessão B", {
		timeout: 10_000,
	});

	await second.close();
});

test("should fill the viewport and switch the editor ui theme", async ({ page }) => {
	const email = uniqueEmail("editor-theme");
	createdEmails.push(email);
	const password = "password123";

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	const shell = page.locator("[data-ui-theme]");
	await expect(shell).toHaveAttribute("data-ui-theme", "dark");

	const layout = await page.evaluate(() => {
		const main = document.querySelector('[aria-label="Área do editor"]')?.getBoundingClientRect();
		const preview = document
			.querySelector('[aria-label="Prévia do portfólio"]')
			?.getBoundingClientRect();
		return {
			viewport: window.innerWidth,
			mainWidth: main?.width ?? 0,
			columnsWidth: (main?.width ?? 0) + (preview?.width ?? 0),
		};
	});

	expect(Math.abs(layout.columnsWidth - layout.viewport)).toBeLessThanOrEqual(2);
	expect(layout.mainWidth).toBeGreaterThan(layout.viewport * 0.5);

	await page.getByRole("button", { name: "Alternar tema do editor" }).click();
	await expect(shell).toHaveAttribute("data-ui-theme", "light");
	await expect(shell).toHaveCSS("background-color", "rgb(248, 250, 252)");
	await expect(page.locator("[data-template]")).toHaveAttribute("data-mode", "dark");
});

test("should keep typed values when switching editor tabs", async ({ page }) => {
	const email = uniqueEmail("editor-tabs");
	createdEmails.push(email);
	const password = "password123";

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	await page.getByLabel("Cargo / Headline").fill("Engenheira de Plataforma");
	await page.getByRole("tab", { name: "Aparência" }).click();
	await page.getByRole("tab", { name: "Perfil" }).click();

	await expect(page.getByLabel("Cargo / Headline")).toHaveValue("Engenheira de Plataforma");
});

test("should copy a public link that opens the published profile", async ({ page }) => {
	const email = uniqueEmail("copy-link");
	createdEmails.push(email);
	const password = "password123";
	const slug = `copy-link-${Date.now().toString(36)}`;

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	const copyButton = page.getByRole("button", { name: "Copiar link do portfólio" });
	await expect(copyButton).toBeDisabled();
	await expect(page.getByText("Rascunho", { exact: true })).toBeVisible();

	await page.getByLabel("Slug Público (/seunome)").fill(slug);
	await expect(page.getByText("Rascunho sincronizado")).toBeVisible({ timeout: 10_000 });
	await page.getByRole("button", { name: "Salvar e Publicar" }).click();
	await expect(page.getByRole("button", { name: "Despublicar" })).toBeVisible();

	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await copyButton.click();
	const copied = await page.evaluate(() => navigator.clipboard.readText());
	const origin = new URL(page.url()).origin;

	expect(copied).toBe(`${origin}/${slug}`);

	await page.goto(copied);
	await expect(page.getByRole("article", { name: /Portfólio de Usuário Teste/ })).toBeVisible();
});

test("should download the pdf from the editor after publishing", async ({ page }) => {
	const email = uniqueEmail("editor-pdf");
	createdEmails.push(email);
	const password = "password123";
	const slug = `editor-pdf-${Date.now().toString(36)}`;

	await signUpAndVerify(page, email, password);
	await login(page, email, password);

	await page.getByLabel("Slug Público (/seunome)").fill(slug);
	await expect(page.getByText("Rascunho sincronizado")).toBeVisible({ timeout: 10_000 });
	await page.getByRole("button", { name: "Salvar e Publicar" }).click();
	await expect(page.getByRole("button", { name: "Despublicar" })).toBeVisible();

	const previewPdf = page.getByRole("link", { name: "Baixar PDF" });
	await expect(previewPdf).toHaveAttribute("href", `/api/pdf/${slug}`);

	const [download] = await Promise.all([page.waitForEvent("download"), previewPdf.click()]);
	expect(download.suggestedFilename()).toBe(`${slug}.pdf`);
});

test("should redirect to login when unauthenticated", async ({ page }) => {
	await page.goto("/dashboard");
	await expect(page).toHaveURL(/\/login/);
});
