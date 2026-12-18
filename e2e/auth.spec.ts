import { credentials, db, expect, login, openAdmin, resetDatabase, test } from "./fixtures";

test.beforeEach(async () => {
  await resetDatabase();
});

test.describe("autenticação", () => {
  test("o painel pede login e não mostra nada sem sessão", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Área reservada" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Administração" })).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("recusa credenciais erradas sem dizer o que falhou", async ({ page }) => {
    await login(page, "palavra-passe-errada-123");
    await expect(page.getByRole("alert")).toHaveText("Email ou palavra-passe incorretos.");
    await expect(page.getByRole("heading", { name: "Administração" })).toHaveCount(0);

    await page.getByLabel("Email").fill("outra-pessoa@example.test");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("alert")).toHaveText("Email ou palavra-passe incorretos.");
  });

  test("entra, mantém a sessão ao recarregar e sai", async ({ page }) => {
    await openAdmin(page);
    await expect(page.getByText(credentials.email)).toBeVisible();

    await page.reload();
    await expect(page.getByRole("heading", { name: "Administração" })).toBeVisible();

    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page.getByRole("heading", { name: "Área reservada" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Área reservada" })).toBeVisible();
  });

  test("o cookie de sessão é HttpOnly, SameSite=Strict e invisível para o JavaScript", async ({ page, context }) => {
    await openAdmin(page);
    const cookie = (await context.cookies()).find((c) => c.name.includes("portfolio_admin"));
    expect(cookie).toBeDefined();
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("Strict");
    expect(cookie?.path).toBe("/");
    expect(await page.evaluate(() => document.cookie)).not.toContain("portfolio_admin");
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}/);
  });

  test("bloqueia após demasiadas tentativas e diz quanto esperar", async ({ page }) => {
    await page.goto("/admin");
    for (let attempt = 0; attempt < 8; attempt += 1) {
      await page.getByLabel("Email").fill(credentials.email);
      await page.getByLabel("Palavra-passe", { exact: true }).fill(`errada-${attempt}-xxxxx`);
      await page.getByRole("button", { name: "Entrar" }).click();
      await expect(page.getByRole("alert")).toBeVisible();
    }
    // Mesmo com a palavra-passe certa, continua bloqueado.
    await page.getByLabel("Palavra-passe", { exact: true }).fill(credentials.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("alert")).toContainText("Demasiadas tentativas");
    await expect(page.getByRole("heading", { name: "Administração" })).toHaveCount(0);
  });

  test("as rotas admin da API recusam pedidos sem sessão", async ({ request }) => {
    expect((await request.get("/api/admin/content")).status()).toBe(401);
    expect((await request.put("/api/admin/content", { data: { baseRevision: 0, content: {} } })).status()).toBe(401);
    expect((await request.get("/api/admin/history")).status()).toBe(401);
    expect((await request.post("/api/admin/upload", { data: "x" })).status()).toBe(401);
    expect((await (await request.get("/api/auth/session")).json()).authenticated).toBe(false);
  });

  test("não aceita pedidos de outra origem (CSRF), mesmo com sessão válida", async ({ page, context, baseURL }) => {
    await openAdmin(page);
    const cookie = (await context.cookies()).find((c) => c.name.includes("portfolio_admin"))!;
    const forged = await context.request.put("/api/admin/content", {
      headers: { Origin: "https://evil.example", Cookie: `${cookie.name}=${cookie.value}` },
      data: { baseRevision: 0, content: {} },
    });
    expect(forged.status()).toBe(403);
    const crossSite = await context.request.post("/api/auth/logout", { headers: { Origin: "https://evil.example" } });
    expect(crossSite.status()).toBe(403);
    // A sessão continua válida: o ataque falhou.
    const session = await (await context.request.get(`${baseURL}/api/auth/session`)).json();
    expect(session.authenticated).toBe(true);
  });

  test("terminar sessão revoga o cookie também no servidor", async ({ page, context }) => {
    await openAdmin(page);
    const cookie = (await context.cookies()).find((c) => c.name.includes("portfolio_admin"))!;
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page.getByRole("heading", { name: "Área reservada" })).toBeVisible();

    // Um atacante que tenha copiado o cookie antes do logout não consegue usá-lo.
    const replay = await context.request.get("/api/admin/content", {
      headers: { Cookie: `${cookie.name}=${cookie.value}` },
    });
    expect(replay.status()).toBe(401);
  });

  test("uma sessão revogada na base de dados deixa de funcionar de imediato", async ({ page }) => {
    await openAdmin(page);
    await db().rpc("bump_admin_session_version");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Área reservada" })).toBeVisible();
  });
});
