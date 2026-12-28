import { expect, firstProject, openAdmin, publishContent, resetDatabase, test } from "./fixtures";
import type { Page } from "@playwright/test";

test.beforeEach(async () => {
  await resetDatabase();
});

const noHorizontalOverflow = async (page: Page) => {
  const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(scroll, "a página não pode ter scroll horizontal").toBeLessThanOrEqual(client);
};

test.describe("responsivo", () => {
  test("site público sem scroll horizontal", async ({ page }) => {
    await publishContent();
    for (const url of ["/", `/project/${firstProject.id}`]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await noHorizontalOverflow(page);
    }
  });

  test("login utilizável", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeInViewport();
    await noHorizontalOverflow(page);
  });

  test("painel sem scroll horizontal em todas as secções", async ({ page }) => {
    await openAdmin(page);
    const nav = page.getByRole("navigation", { name: "Secções" });
    for (const section of ["Geral", "Sobre mim", "Percurso", "Projetos", "Contactos", "Textos", "Versões"]) {
      await nav.getByRole("button", { name: section }).click();
      await expect(page.getByRole("heading", { level: 2, name: section })).toBeVisible();
      await noHorizontalOverflow(page);
    }
    await nav.getByRole("button", { name: "Projetos" }).click();
    await page.getByRole("button", { name: firstProject.title }).click();
    await noHorizontalOverflow(page);
    await expect(page.getByTestId("save-button")).toBeVisible();
  });
});
