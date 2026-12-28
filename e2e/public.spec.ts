import type { Page } from "@playwright/test";
import { expect, firstProject, mixedCaseProject, publishContent, resetDatabase, site, test } from "./fixtures";

const heroHeading = `${site.hero.name}.`;
const projectCount = site.projects.length;
const github = site.contact.links.find((l) => l.platform === "github")!;

test.beforeEach(async () => {
  await resetDatabase();
  await publishContent();
});

test.describe("site público", () => {
  test("mostra todas as secções com o conteúdo original", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(site.meta.title);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heroHeading);
    await expect(page.getByText(site.hero.role)).toBeVisible();
    for (const section of ["about", "journey", "projects", "contact"]) {
      await expect(page.locator(`section#${section}`)).toBeAttached();
    }
    await expect(page.locator("#projects article")).toHaveCount(projectCount);
    await expect(page.getByText(`© ${new Date().getFullYear()} ${site.hero.name}. All rights reserved.`)).toBeVisible();
  });

  test("as ligações de contacto apontam para os sítios certos", async ({ page }) => {
    await page.goto("/");
    const contact = page.locator("#contact");
    await expect(contact.getByRole("link", { name: /GitHub/ })).toHaveAttribute("href", github.url);
    await expect(contact.getByRole("link", { name: /Email/ })).toHaveAttribute("href", /^mailto:/);
    for (const link of await contact.getByRole("link", { name: /GitHub|LinkedIn/ }).all()) {
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  test("o menu leva às secções", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation").getByRole("link", { name: "Projects" }).click();
    await expect(page.locator("#projects")).toBeInViewport();
  });

  test("a janela de detalhes do percurso abre e fecha", async ({ page }) => {
    await page.goto("/");
    await page.locator("#journey").scrollIntoViewIfNeeded();
    await page.locator("#journey").getByText(site.timeline[0]!.title, { exact: true }).first().click();
    await expect(page.getByText("Work Experience")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByText("Work Experience")).toBeHidden();
  });

  test("abre a página de um projeto, com galeria e lightbox", async ({ page }) => {
    await page.goto("/");
    await page.locator("#projects").getByRole("link", { name: firstProject.title }).click();
    await expect(page).toHaveURL(new RegExp(`/project/${firstProject.id}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(firstProject.title);
    await expect(page.getByRole("heading", { name: "Key Features" })).toBeVisible();

    const thumbnails = page.getByRole("button", { name: new RegExp(`^${firstProject.title} \\(\\d+/\\d+\\)`) });
    expect(await thumbnails.count()).toBeGreaterThan(1);
    const main = page.getByRole("img", { name: firstProject.title }).first();
    const before = await main.getAttribute("src");
    await thumbnails.nth(1).click();
    await expect(main).not.toHaveAttribute("src", before ?? "");

    await main.click();
    await expect(page.getByRole("img", { name: firstProject.title })).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("img", { name: firstProject.title })).toHaveCount(1);
    await page.getByRole("link", { name: "Back to Projects" }).click();
    await expect(page).toHaveURL(/\/#projects$/);
  });

  test("links diretos a projetos funcionam (inclui o id com maiúsculas)", async ({ page }) => {
    await page.goto(`/project/${mixedCaseProject.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(mixedCaseProject.title);
  });

  test("projeto inexistente e rota inexistente mostram mensagens claras", async ({ page }) => {
    await page.goto("/project/nao-existe");
    await expect(page.getByRole("heading", { name: "Project Not Found" })).toBeVisible();
    await page.goto("/uma/rota/qualquer");
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });

  const unavailable = async (page: Page) => {
    await expect(page.getByRole("heading", { name: "Site temporarily unavailable" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(site.hero.name)).toHaveCount(0);
  };

  test("mostra a página de indisponível se a API estiver em baixo", async ({ page }) => {
    await page.route("**/api/content", (route) => route.abort("connectionrefused"));
    await page.goto("/");
    await unavailable(page);
  });

  test("mostra a página de indisponível se a API devolver 503", async ({ page }) => {
    await page.route("**/api/content", (route) => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
    await page.goto("/");
    await unavailable(page);
  });

  test("não mostra conteúdo corrompido vindo da API", async ({ page }) => {
    await page.route("**/api/content", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ revision: 1, updatedAt: null, content: { lixo: true } }) }),
    );
    await page.goto("/");
    await unavailable(page);
  });

  test("o ecrã de carregamento só sai quando as imagens chegam", async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(`**${site.about.photo.src}`, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("content-loading")).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(0);
    release();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heroHeading);
  });

  test("não há ligação para a área de administração em lado nenhum", async ({ page }) => {
    for (const url of ["/", `/project/${firstProject.id}`]) {
      await page.goto(url);
      await expect(page.locator('a[href*="admin" i]')).toHaveCount(0);
      expect(await page.content()).not.toMatch(/href="[^"]*admin/i);
    }
  });

  test("serve cabeçalhos de segurança e uma CSP restritiva", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    const csp = headers["content-security-policy"] ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self';");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  test("a API pública não aceita escritas nem expõe segredos", async ({ request }) => {
    expect((await request.post("/api/content", { data: {} })).status()).toBe(405);
    const body = await (await request.get("/api/content")).text();
    expect(body).not.toMatch(/service_role|SESSION_SECRET|eyJ[A-Za-z0-9_-]{20,}/);
  });

  test("rotas /api inexistentes ou internas dão 404 em JSON", async ({ request }) => {
    for (const path of ["/api/nao-existe", "/api/_lib/app", "/api/admin"]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(404);
      expect(response.headers()["content-type"]).toContain("application/json");
    }
  });
});
