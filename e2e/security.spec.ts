/**
 * Segurança "de fora": o que um atacante consegue ver, pedir ou injetar no site já construído
 * (o mesmo build e os mesmos cabeçalhos que vão para a Vercel).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { credentials, db, expect, firstProject, openAdmin, resetDatabase, site, test } from "./fixtures";

const DIST = join(process.cwd(), "dist");

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

test.beforeEach(async () => {
  await resetDatabase();
});

const PAGES = ["/", "/admin", `/project/${firstProject.id}`, "/nao-existe"];

test.describe("cabeçalhos de segurança", () => {
  for (const path of PAGES) {
    test(`${path} traz todos os cabeçalhos de proteção`, async ({ request }) => {
      const response = await request.get(path);
      const h = response.headers();
      const csp = h["content-security-policy"] ?? "";
      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain("script-src 'self'");
      expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("base-uri 'self'");
      expect(csp).toContain("form-action 'self'");
      expect(h["x-content-type-options"]).toBe("nosniff");
      expect(h["x-frame-options"]).toBe("DENY");
      expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(h["permissions-policy"]).toContain("camera=()");
      expect(h["cross-origin-opener-policy"]).toBe("same-origin");
      // (HSTS e o X-Robots-Tag do /admin só existem na Vercel: ver api/vercel-config.test.ts)
      // não revela a tecnologia do servidor nem põe cookies em páginas públicas
      expect(h["x-powered-by"]).toBeUndefined();
      expect(h["set-cookie"]).toBeUndefined();
    });
  }

  test("as respostas da API nunca ficam em cache privado nem partilham cookies", async ({ request }) => {
    for (const path of ["/api/auth/session", "/api/admin/content", "/api/admin/history"]) {
      const response = await request.get(path);
      expect(response.headers()["cache-control"], path).toContain("no-store");
      expect(response.headers()["x-content-type-options"], path).toBe("nosniff");
      expect(response.headers()["set-cookie"], path).toBeUndefined();
    }
    const pub = await request.get("/api/content");
    expect(pub.headers()["set-cookie"]).toBeUndefined();
    expect(pub.headers()["access-control-allow-origin"]).toBeUndefined();
  });
});

test.describe("nada de privado exposto", () => {
  const SENSITIVE = [
    "/.env",
    "/.env.local",
    "/.git/config",
    "/.git/HEAD",
    "/.gitignore",
    "/package.json",
    "/package-lock.json",
    "/vite.config.ts",
    "/vercel.json",
    "/tsconfig.json",
    "/supabase/migrations/20261218120000_init.sql",
    "/api/_lib/app.ts",
    "/api/_lib/env.ts",
    "/shared/content.ts",
    "/src/main.tsx",
    "/docs/modelo-importacao.json",
    "/e2e/.state/credentials.json",
    "/scripts/create-admin.ts",
    "/private/content.json",
    "/node_modules/.package-lock.json",
    "/%2e%2e/package.json",
    "/..%2f..%2fpackage.json",
    "/assets/../../package.json",
    "/%00",
    "/.claude/settings.local.json",
    "/CLAUDE.md",
  ];

  for (const path of SENSITIVE) {
    test(`${path} não devolve ficheiros do projeto`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      const body = await response.text();
      // Aceita-se a página da aplicação (SPA) ou um erro, nunca o conteúdo de um ficheiro.
      expect(response.status()).toBeLessThan(500);
      expect(body).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY|SESSION_SECRET|service_role|BEGIN [A-Z ]*PRIVATE KEY|"scripts"\s*:|create table|\[core\]|ref: refs\//);
      if (response.status() === 200) expect(response.headers()["content-type"]).toContain("text/html");
    });
  }

  test("o build não inclui mapas de código nem ficheiros de configuração", async () => {
    const files = walk(DIST).map((file) => file.replace(DIST, "").replace(/\\/g, "/"));
    expect(files.filter((file) => /\.map$/.test(file))).toEqual([]);
    expect(files.filter((file) => /(^|\/)(\.env|\.git|package\.json|tsconfig|vercel\.json)/.test(file))).toEqual([]);
    expect(files.filter((file) => /\.(ts|tsx|sql|md)$/.test(file))).toEqual([]);
  });

  test("nenhum segredo (chaves, segredo de sessão, email do admin) vai no código enviado ao browser", async () => {
    const bundle = walk(DIST)
      .filter((file) => /\.(js|css|html|json)$/.test(file))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");

    const secrets: Record<string, string | undefined> = {
      "chave de serviço": process.env.SUPABASE_SERVICE_ROLE_KEY,
      "chave pública (anon)": process.env.SUPABASE_ANON_KEY,
      "segredo de sessão": credentials.sessionSecret,
      "palavra-passe de teste": credentials.password,
    };
    for (const [name, value] of Object.entries(secrets)) {
      expect(value, `${name} em falta no ambiente do teste`).toBeTruthy();
      expect(bundle.includes(value!), `${name} apareceu no código do site`).toBe(false);
    }
    expect(bundle).not.toContain(credentials.email);
    expect(bundle).not.toMatch(/service_role|SUPABASE_SERVICE_ROLE_KEY|SESSION_SECRET/);
    expect(bundle).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/); // nenhum JWT
    // o cliente nunca fala diretamente com o Supabase
    expect(bundle).not.toMatch(/https?:\/\/(127\.0\.0\.1|localhost):54321/);
  });

  test("a página pública não aponta para a área de administração", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#projects article")).toHaveCount(site.projects.length);
    await expect(page.locator('a[href*="admin"]')).toHaveCount(0);
    expect(await page.content()).not.toMatch(/href="[^"]*admin/i);
    expect(await page.evaluate(() => document.cookie)).toBe("");
    // só guarda preferências públicas (tema e cópia do conteúdo público), nada de sessão
    expect(await page.evaluate(() => Object.keys(window.localStorage).sort())).toEqual(["portfolio:content:v1", "theme"]);
    expect(await page.evaluate(() => Object.keys(window.sessionStorage))).toEqual([]);
  });
});

test.describe("a API não se deixa enganar", () => {
  test("não responde a CORS: outro site não consegue ler nem escrever", async ({ request }) => {
    for (const path of ["/api/content", "/api/auth/session", "/api/admin/content"]) {
      const preflight = await request.fetch(path, {
        method: "OPTIONS",
        headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "PUT" },
      });
      expect(preflight.headers()["access-control-allow-origin"], path).toBeUndefined();
      expect(preflight.headers()["access-control-allow-credentials"], path).toBeUndefined();
      const simple = await request.get(path, { headers: { Origin: "https://evil.example" } });
      expect(simple.headers()["access-control-allow-origin"], path).toBeUndefined();
    }
  });

  test("rotas inexistentes, métodos estranhos e caminhos malformados dão erro controlado", async ({ request }) => {
    for (const path of ["/api/nao-existe", "/api/admin", "/api/admin/", "/api//content", "/api/content/../admin/content", "/api/_lib/app", "/api/auth/login%00"]) {
      const response = await request.get(path);
      expect(response.status(), path).toBeLessThan(500);
      expect(await response.text(), path).not.toMatch(/at \w+ \(|node_modules|stack|SUPABASE/i);
      expect([401, 404, 405, 200]).toContain(response.status());
    }
    expect((await request.delete("/api/content")).status()).toBe(405);
    expect((await request.put("/api/content", { data: {} })).status()).toBe(405);
    expect((await request.post("/api/auth/session")).status()).toBe(405);
    expect((await request.get("/api/auth/login")).status()).toBe(405);
  });

  test("injeção em parâmetros e no corpo não chega à base de dados", async ({ request }) => {
    const payloads = ["1; drop table site_content", "1 or 1=1", "' OR '1'='1", "../../etc/passwd", "%00", "<script>alert(1)</script>", "1e999"];
    for (const value of payloads) {
      const response = await request.get(`/api/admin/history?id=${encodeURIComponent(value)}`);
      expect(response.status(), value).toBe(401); // nem chega a ser validado sem sessão
    }
    const login = await request.post("/api/auth/login", {
      data: { email: "admin' OR '1'='1", password: "' OR '1'='1" },
    });
    expect(login.status()).toBe(401);
    expect((await login.text())).not.toMatch(/syntax|sql|postgres|supabase/i);
    expect((await db().from("site_content").select("*", { count: "exact", head: true })).error).toBeNull();
  });

  test("login: erros não revelam se o email existe nem expõem detalhes internos", async ({ request }) => {
    const wrongPassword = await request.post("/api/auth/login", { data: { email: credentials.email, password: "errada-errada-errada" } });
    const unknownEmail = await request.post("/api/auth/login", { data: { email: "ninguem@example.test", password: "errada-errada-errada" } });
    expect(wrongPassword.status()).toBe(401);
    expect(unknownEmail.status()).toBe(401);
    expect(await wrongPassword.json()).toEqual(await unknownEmail.json());
  });

  test("uma sessão forjada ou de outro tipo não abre o painel", async ({ request, baseURL }) => {
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(JSON.stringify({ sub: credentials.email, sv: 1, exp: 9999999999, iss: "portfolio-admin", aud: "portfolio-admin-api" })).toString("base64url");
    for (const cookie of [`${header}.${payload}.`, `${header}.${payload}.AAAA`, "admin", "true", "../", "' OR 1=1"]) {
      const response = await request.get(`${baseURL}/api/admin/content`, { headers: { Cookie: `portfolio_admin=${cookie}` } });
      expect(response.status(), cookie).toBe(401);
    }
    // o email do admin no cabeçalho/outros sítios não dá acesso
    const spoof = await request.get(`${baseURL}/api/admin/content`, { headers: { "X-User-Email": credentials.email, Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY}` } });
    expect(spoof.status()).toBe(401);
  });
});

test.describe("conteúdo malicioso não executa no site", () => {
  const XSS = [
    `<img src=x onerror="window.__xss=1">`,
    `<script>window.__xss=1</script>`,
    `"><svg onload=window.__xss=1>`,
    `<iframe srcdoc="<script>parent.__xss=1</script>"></iframe>`,
    `{{constructor.constructor('window.__xss=1')()}}`,
    `<a href="javascript:window.__xss=1">x</a>`,
  ];

  test("HTML/JavaScript guardado nos textos aparece como texto e nunca executa", async ({ page, browser }) => {
    await openAdmin(page);
    const current = await (await page.request.get("/api/admin/content")).json();
    const content = structuredClone(current.content);
    content.hero.name = XSS[0];
    content.hero.tagline = XSS[1];
    content.about.story.paragraphs = [XSS[2]!, XSS[3]!];
    content.about.hardSkills.items = [XSS[4]!];
    content.projects[0].title = XSS[0];
    content.projects[0].shortDescription = XSS[1];
    content.projects[0].fullDescription = `${XSS[2]}\n\n${XSS[3]}`;
    content.projects[0].features = [XSS[5]!];
    content.timeline[0].title = XSS[2];
    content.footer.text = XSS[3];
    content.meta.title = XSS[1];
    const saved = await page.request.put("/api/admin/content", { data: { baseRevision: current.revision, content } });
    expect(saved.status(), await saved.text()).toBe(200);

    const visitor = await (await browser.newContext()).newPage();
    const dialogs: string[] = [];
    visitor.on("dialog", async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });
    for (const path of ["/", `/project/${firstProject.id}`]) {
      await visitor.goto(path);
      await visitor.waitForTimeout(800);
      expect(await visitor.evaluate(() => (window as unknown as { __xss?: number }).__xss), path).toBeUndefined();
      // nenhum elemento perigoso foi criado a partir do texto
      expect(await visitor.locator("main img[src='x'], main svg[onload], main iframe[srcdoc], main script").count(), path).toBe(0);
    }
    await visitor.goto("/");
    await expect(visitor.getByRole("heading", { level: 1 })).toContainText("<img src=x");
    expect(dialogs).toEqual([]);
    await visitor.close();
  });

  test("ligações perigosas e imagens externas são recusadas ao guardar", async ({ page }) => {
    await openAdmin(page);
    const current = await (await page.request.get("/api/admin/content")).json();
    const attempts: [string, (c: typeof current.content) => void][] = [
      ["javascript: num link", (c) => (c.contact.links[0].url = "javascript:alert(1)")],
      ["data: numa imagem", (c) => (c.about.photo.src = "data:image/svg+xml,<svg onload=alert(1)>")],
      ["http (sem s) numa imagem", (c) => (c.projects[0].image = "http://evil.example/x.png")],
      ["//host numa imagem", (c) => (c.projects[0].image = "//evil.example/x.png")],
      ["vbscript:", (c) => (c.contact.links[0].url = "vbscript:msgbox(1)")],
      ["URL com credenciais e quebra de linha", (c) => (c.projects[0].githubUrl = "https://github.com/\r\nSet-Cookie: x=1")],
      ["caminho com ..", (c) => (c.projects[0].image = "/../../etc/passwd")],
      ["identificador com barra", (c) => (c.projects[0].id = "a/b")],
      ["identificador __proto__", (c) => (c.projects[0].id = "__proto__/x")],
    ];
    for (const [label, mutate] of attempts) {
      const content = structuredClone(current.content);
      mutate(content);
      const response = await page.request.put("/api/admin/content", { data: { baseRevision: current.revision, content } });
      expect(response.status(), label).toBe(422);
    }
    // nada foi gravado
    expect((await (await page.request.get("/api/admin/content")).json()).revision).toBe(current.revision);
  });

  test("chaves perigosas (__proto__, constructor) não poluem nem passam", async ({ page }) => {
    await openAdmin(page);
    const current = await (await page.request.get("/api/admin/content")).json();
    const body = `{"baseRevision":${current.revision},"content":${JSON.stringify(current.content).replace(/^\{/, '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},')}}`;
    const response = await page.request.put("/api/admin/content", { headers: { "Content-Type": "application/json" }, data: body });
    expect([200, 422]).toContain(response.status());
    const stored = JSON.stringify((await db().from("site_content").select("content").single()).data?.content ?? {});
    expect(stored).not.toContain("polluted");
    expect(await (await page.request.get("/api/content")).text()).not.toContain("polluted");
  });
});

test.describe("clickjacking e abertura por outros sites", () => {
  test("o site não pode ser posto dentro de uma frame de outro site", async ({ page }) => {
    await page.setContent(`<iframe id="f" src="http://localhost:5199/"></iframe>`);
    // a CSP frame-ancestors 'none' faz o browser recusar; a frame fica sem conteúdo útil
    await page.waitForTimeout(1500);
    const frame = page.frames().find((f) => f.url().startsWith("http://localhost:5199"));
    if (frame) expect(await frame.locator("#projects").count()).toBe(0);
  });
});
