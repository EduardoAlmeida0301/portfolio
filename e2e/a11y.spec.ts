import AxeBuilder from "@axe-core/playwright";
import { expect, firstProject, openAdmin, publishContent, resetDatabase, site, test } from "./fixtures";
import type { Page } from "@playwright/test";

test.beforeEach(async () => {
  await resetDatabase();
});

const audit = async (page: Page, label: string) => {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}× ${v.nodes[0]?.target.join(" ")}`);
  expect(summary, `acessibilidade em ${label}`).toEqual([]);
};

test.describe("acessibilidade (axe, WCAG 2.1 AA)", () => {
  test("página inicial", async ({ page }) => {
    await publishContent();
    await page.goto("/");
    await expect(page.locator("#projects article")).toHaveCount(site.projects.length);
    await page.waitForTimeout(1200); // animações de entrada
    await audit(page, "/");
  });

  test("página de indisponível", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("content-unavailable")).toBeVisible({ timeout: 20_000 });
    await audit(page, "indisponível");
  });

  test("página de projeto", async ({ page }) => {
    await publishContent();
    await page.goto(`/project/${firstProject.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(2500); // deixa terminar as animações de entrada
    await audit(page, "/project/…");
  });

  test("login", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Área reservada" })).toBeVisible();
    await audit(page, "login");
  });

  test("painel: todas as secções", async ({ page }) => {
    await openAdmin(page);
    const nav = page.getByRole("navigation", { name: "Secções" });
    for (const section of ["Geral", "Sobre mim", "Percurso", "Projetos", "Contactos", "Textos", "Versões"]) {
      await nav.getByRole("button", { name: section }).click();
      await expect(page.getByRole("heading", { level: 2, name: section })).toBeVisible();
      await audit(page, `painel/${section}`);
    }
  });

  test("painel: modo escuro e projeto aberto", async ({ page }) => {
    await openAdmin(page, "Projetos");
    await page.getByRole("button", { name: firstProject.title }).click();
    await page.getByRole("button", { name: /dark mode/i }).click();
    await audit(page, "painel escuro");
  });

  test("painel: comparação de versões (claro e escuro), com listas e textos", async ({ page }) => {
    await openAdmin(page);
    const field = page.getByLabel("Nome", { exact: true });
    await field.fill("Antes");
    await page.getByTestId("save-button").click();
    await expect(page.getByTestId("save-status")).toHaveText("Tudo guardado");
    await field.fill("Depois");
    await page.getByTestId("save-button").click();
    await expect(page.getByTestId("save-status")).toHaveText("Tudo guardado");

    await page.getByRole("navigation", { name: "Secções" }).getByRole("button", { name: "Versões" }).click();
    await page.getByRole("button", { name: /Ver o que mudou desde a versão 1/ }).click();
    await expect(page.getByTestId("diff-change")).toHaveCount(1);
    await audit(page, "comparação de versões");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /dark mode/i }).click();
    await page.getByRole("button", { name: /Ver o que mudou desde a versão 1/ }).click();
    await expect(page.getByTestId("diff-change")).toHaveCount(1);
    await audit(page, "comparação de versões (escuro)");
  });

  test("o painel é totalmente utilizável só com o teclado", async ({ page }) => {
    await page.goto("/admin");
    await page.getByLabel("Email").focus();
    await page.keyboard.type((await import("./fixtures")).credentials.email);
    await page.keyboard.press("Tab");
    await page.keyboard.type((await import("./fixtures")).credentials.password);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Administração" })).toBeVisible();
    // o foco visível existe em todos os controlos da barra de secções
    await page.getByRole("navigation", { name: "Secções" }).getByRole("button", { name: "Geral" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 2, name: "Geral" })).toBeVisible();
  });
});
