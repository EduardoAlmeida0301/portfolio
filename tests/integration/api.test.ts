import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { LOGIN_LIMITS } from "../../api/_lib/app.ts";
import { SESSION_TTL_SECONDS } from "../../api/_lib/session.ts";
import { defaultContent } from "../../shared/defaultContent.ts";
import type { SiteContent } from "../../shared/content.ts";
import { TEST_PASSWORD, TINY_PNG, bodyOf, cookieFrom, createHarness, request, type Harness } from "./helpers.ts";

const content = (mutate?: (c: SiteContent) => void): SiteContent => {
  const copy = structuredClone(defaultContent);
  mutate?.(copy);
  return copy;
};

let h: Harness;
let cookie: string;

beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.cleanup();
});
beforeEach(async () => {
  await h.clearState();
  cookie = await h.loginCookie();
});

const put = (body: unknown, options: { cookie?: string | null; headers?: Record<string, string>; origin?: string | null } = {}) =>
  h.api.adminContent(
    request("/api/admin/content", {
      method: "PUT",
      json: body,
      cookie: options.cookie === null ? undefined : (options.cookie ?? cookie),
      headers: options.headers,
      origin: options.origin,
    }),
  );

describe("GET /api/content (público)", () => {
  it("devolve o conteúdo por omissão com revisão 0 quando a BD está vazia", async () => {
    const response = await h.api.publicContent(request("/api/content"));
    const body = await bodyOf(response);
    expect(response.status).toBe(200);
    expect(body.revision).toBe(0);
    expect(body.content.hero.name).toBe(defaultContent.hero.name);
  });

  it("é cacheável pela CDN, mas o browser reconfirma sempre, e não expõe cookies", async () => {
    const response = await h.api.publicContent(request("/api/content"));
    expect(response.headers.get("vercel-cdn-cache-control")).toContain("max-age=30");
    expect(response.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("recusa métodos diferentes de GET", async () => {
    const response = await h.api.publicContent(request("/api/content", { method: "POST", json: {} }));
    expect(response.status).toBe(405);
  });

  it("cai para o default se o conteúdo guardado estiver corrompido", async () => {
    await h.deps.admin.from("site_content").insert({ id: 1, content: { lixo: true }, revision: 3 });
    const body = await bodyOf(await h.api.publicContent(request("/api/content")));
    expect(body.revision).toBe(3);
    expect(body.content.hero.name).toBe(defaultContent.hero.name);
  });
});

describe("login", () => {
  const login = (email: string, password: string, ip: string, extra: Record<string, string> = {}) =>
    h.api.login(request("/api/auth/login", { method: "POST", json: { email, password }, ip, headers: extra }));

  it("entra com as credenciais corretas e define um cookie seguro", async () => {
    const response = await login(h.adminEmail, TEST_PASSWORD, "192.0.2.1");
    expect(response.status).toBe(200);
    expect((await bodyOf(response)).authenticated).toBe(true);
    const setCookie = response.headers.getSetCookie()[0]!;
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/SameSite=Strict/);
    expect(setCookie).toMatch(new RegExp(`Max-Age=${SESSION_TTL_SECONDS}`));
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("em HTTPS usa o prefixo __Host- e Secure, e esse cookie só vale em HTTPS", async () => {
    const base = "https://portfolio.example";
    const response = await h.api.login(
      request("/api/auth/login", { method: "POST", json: { email: h.adminEmail, password: TEST_PASSWORD }, ip: "192.0.2.2", base }),
    );
    expect(response.status).toBe(200);
    const setCookie = response.headers.getSetCookie()[0]!;
    expect(setCookie).toMatch(/^__Host-portfolio_admin=/);
    expect(setCookie).toMatch(/; Secure/);
    expect(setCookie).toMatch(/Path=\//);
    expect(setCookie).not.toMatch(/Domain=/);

    const secureCookie = cookieFrom(response);
    const viaHttps = await h.api.session(request("/api/auth/session", { cookie: secureCookie, base }));
    expect((await bodyOf(viaHttps)).authenticated).toBe(true);
    const viaHttp = await h.api.session(request("/api/auth/session", { cookie: secureCookie }));
    expect((await bodyOf(viaHttp)).authenticated).toBe(false);
  });

  it("dá a mesma resposta para password errada, email inexistente e utilizador não-admin", async () => {
    const other = `other-${crypto.randomUUID()}@example.test`;
    await h.deps.admin.auth.admin.createUser({ email: other, password: TEST_PASSWORD, email_confirm: true });

    const wrongPassword = await login(h.adminEmail, "palavra-errada-123", "192.0.2.3");
    const unknown = await login("ninguem@example.test", "palavra-errada-123", "192.0.2.4");
    const notAdmin = await login(other, TEST_PASSWORD, "192.0.2.5");

    for (const response of [wrongPassword, unknown, notAdmin]) {
      expect(response.status).toBe(401);
      expect(response.headers.get("set-cookie")).toBeNull();
    }
    const bodies = await Promise.all([wrongPassword, unknown, notAdmin].map((r) => bodyOf(r)));
    expect(bodies[0]).toEqual(bodies[1]);
    expect(bodies[1]).toEqual(bodies[2]);
  });

  it("bloqueia o IP após demasiadas falhas, mesmo com a password certa", async () => {
    const ip = "198.51.100.7";
    for (let i = 0; i < LOGIN_LIMITS.ip.max; i += 1) {
      expect((await login(h.adminEmail, "errada-errada-123", ip)).status).toBe(401);
    }
    const locked = await login(h.adminEmail, TEST_PASSWORD, ip);
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0);
    // Outro IP não é afetado.
    expect((await login(h.adminEmail, TEST_PASSWORD, "198.51.100.8")).status).toBe(200);
  });

  it("rejeita corpo inválido, tipo errado e origem externa", async () => {
    expect((await h.api.login(request("/api/auth/login", { method: "POST", json: { email: "x" } }))).status).toBe(400);
    expect(
      (await h.api.login(request("/api/auth/login", { method: "POST", body: "email=a&password=b", headers: { "content-type": "application/x-www-form-urlencoded" } }))).status,
    ).toBe(415);
    expect(
      (await h.api.login(request("/api/auth/login", { method: "POST", json: { email: h.adminEmail, password: TEST_PASSWORD }, origin: "https://evil.example" }))).status,
    ).toBe(403);
    expect((await h.api.login(request("/api/auth/login", { method: "GET" }))).status).toBe(405);
  });

  it("não aceita corpos enormes", async () => {
    const huge = { email: h.adminEmail, password: "x".repeat(10_000) };
    expect((await h.api.login(request("/api/auth/login", { method: "POST", json: huge }))).status).toBe(413);
  });
});

describe("sessão", () => {
  it("GET /api/auth/session reflete o estado", async () => {
    const anonymous = await bodyOf(await h.api.session(request("/api/auth/session")));
    expect(anonymous.authenticated).toBe(false);
    const logged = await bodyOf(await h.api.session(request("/api/auth/session", { cookie })));
    expect(logged).toEqual({ authenticated: true, email: h.adminEmail });
  });

  it("recusa cookies adulterados ou de outro segredo", async () => {
    const [name, token] = cookie.split("=") as [string, string];
    const tampered = `${name}=${token.slice(0, -3)}abc`;
    expect((await bodyOf(await h.api.session(request("/api/auth/session", { cookie: tampered })))).authenticated).toBe(false);
    expect((await bodyOf(await h.api.session(request("/api/auth/session", { cookie: `${name}=nao.e.jwt` })))).authenticated).toBe(false);
  });

  it("a sessão expira", async () => {
    const future = new Date(Date.now() + (SESSION_TTL_SECONDS + 60) * 1000);
    const later = await createHarness({ now: () => future });
    try {
      const fresh = await later.loginCookie();
      // O token foi emitido "no futuro" e verificado no mesmo instante: válido.
      expect((await bodyOf(await later.api.session(request("/api/auth/session", { cookie: fresh })))).authenticated).toBe(true);
      // O cookie criado agora (relógio real) já expirou para quem tem o relógio no futuro.
      expect((await bodyOf(await later.api.session(request("/api/auth/session", { cookie })))).authenticated).toBe(false);
    } finally {
      await later.cleanup();
    }
  });

  it("logout limpa o cookie e revoga todas as sessões", async () => {
    const other = await h.loginCookie();
    const response = await h.api.logout(request("/api/auth/logout", { method: "POST", cookie }));
    expect(response.status).toBe(204);
    expect(response.headers.getSetCookie()[0]).toMatch(/Max-Age=0/);
    // Quem tinha o cookie antigo (outro dispositivo) deixa de ter acesso.
    for (const stale of [cookie, other]) {
      expect((await bodyOf(await h.api.session(request("/api/auth/session", { cookie: stale })))).authenticated).toBe(false);
    }
    expect((await put({ baseRevision: 0, content: content() }, { cookie: other })).status).toBe(401);
  });

  it("logout sem sessão é inofensivo", async () => {
    expect((await h.api.logout(request("/api/auth/logout", { method: "POST" }))).status).toBe(204);
  });
});

describe("PUT /api/admin/content", () => {
  it("exige autenticação", async () => {
    expect((await put({ baseRevision: 0, content: content() }, { cookie: null })).status).toBe(401);
    expect((await h.api.adminContent(request("/api/admin/content"))).status).toBe(401);
  });

  it("guarda, incrementa a revisão e o site público passa a mostrar o novo conteúdo", async () => {
    const edited = content((c) => {
      c.hero.name = "Nome Editado";
    });
    const saved = await put({ baseRevision: 0, content: edited });
    expect(saved.status).toBe(200);
    expect((await bodyOf(saved)).revision).toBe(1);

    const publicBody = await bodyOf(await h.api.publicContent(request("/api/content")));
    expect(publicBody.revision).toBe(1);
    expect(publicBody.content.hero.name).toBe("Nome Editado");

    const adminBody = await bodyOf(await h.api.adminContent(request("/api/admin/content", { cookie })));
    expect(adminBody.content.hero.name).toBe("Nome Editado");
    expect(adminBody.revision).toBe(1);
  });

  it("deteta edições concorrentes (409) sem perder dados", async () => {
    await put({ baseRevision: 0, content: content((c) => void (c.hero.name = "A")) });
    const stale = await put({ baseRevision: 0, content: content((c) => void (c.hero.name = "B")) });
    expect(stale.status).toBe(409);
    expect((await bodyOf(stale)).error.currentRevision).toBe(1);
    const current = await bodyOf(await h.api.publicContent(request("/api/content")));
    expect(current.content.hero.name).toBe("A");
  });

  it("duas gravações simultâneas com a mesma base: só uma vence", async () => {
    await put({ baseRevision: 0, content: content() });
    const results = await Promise.all(
      ["X", "Y", "Z"].map((name) => put({ baseRevision: 1, content: content((c) => void (c.hero.name = name)) })),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409, 409]);
  });

  it("devolve 422 com a lista de erros para conteúdo inválido", async () => {
    const response = await put({ baseRevision: 0, content: content((c) => void (c.hero.name = "")) });
    expect(response.status).toBe(422);
    const body = await bodyOf(response);
    expect(body.error.code).toBe("validation_failed");
    expect(body.error.issues[0].path).toBe("hero.name");
  });

  it.each([
    ["javascript: em ligação", (c: SiteContent) => void (c.contact.links[0]!.url = "javascript:alert(1)")],
    ["data: em imagem", (c: SiteContent) => void (c.about.photo.src = "data:image/svg+xml;base64,PHN2Zz4=")],
    ["//host em imagem", (c: SiteContent) => void (c.about.photo.src = "//evil.example/x.png")],
    ["travessia de pasta", (c: SiteContent) => void (c.about.photo.src = "/../../etc/passwd")],
    ["id de projeto inválido", (c: SiteContent) => void (c.projects[0]!.id = "id com espaços")],
    ["projetos duplicados", (c: SiteContent) => void (c.projects[1]!.id = c.projects[0]!.id)],
    ["rede duplicada", (c: SiteContent) => void (c.contact.links[1]!.platform = c.contact.links[0]!.platform)],
    ["tipo de timeline inválido", (c: SiteContent) => void ((c.timeline[0] as { type: string }).type = "hack")],
    ["texto gigante", (c: SiteContent) => void (c.projects[0]!.fullDescription = "a".repeat(6001))],
  ])("rejeita %s", async (_name, mutate) => {
    expect((await put({ baseRevision: 0, content: content(mutate) })).status).toBe(422);
  });

  it("ignora campos desconhecidos (não os grava)", async () => {
    const polluted = { ...content(), __proto__: { admin: true }, extra: "x" } as unknown;
    const response = await put({ baseRevision: 0, content: polluted });
    expect(response.status).toBe(200);
    const stored = (await bodyOf(await h.api.publicContent(request("/api/content")))).content;
    expect(stored.extra).toBeUndefined();
  });

  it("guarda texto com HTML como texto simples (sem o interpretar)", async () => {
    const xss = '<img src=x onerror="alert(1)">';
    const response = await put({ baseRevision: 0, content: content((c) => void (c.hero.name = xss)) });
    expect(response.status).toBe(200);
    expect((await bodyOf(await h.api.publicContent(request("/api/content")))).content.hero.name).toBe(xss);
  });

  it("rejeita tipo errado, corpo gigante, JSON inválido e origem externa", async () => {
    const send = (init: Parameters<typeof request>[1]) => h.api.adminContent(request("/api/admin/content", { method: "PUT", cookie, ...init }));
    expect((await send({ body: "x", headers: { "content-type": "text/plain" } })).status).toBe(415);
    expect((await send({ body: "{nao json", headers: { "content-type": "application/json" } })).status).toBe(400);
    expect((await send({ json: { baseRevision: 0, content: { big: "a".repeat(400_000) } } })).status).toBe(413);
    expect((await send({ json: { baseRevision: "0", content: content() } })).status).toBe(400);
    expect((await put({ baseRevision: 0, content: content() }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await put({ baseRevision: 0, content: content() }, { headers: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
  });

  it("recusa métodos não suportados", async () => {
    expect((await h.api.adminContent(request("/api/admin/content", { method: "DELETE", cookie }))).status).toBe(405);
  });
});

describe("histórico", () => {
  it("lista versões anteriores e devolve o conteúdo de cada uma", async () => {
    await put({ baseRevision: 0, content: content((c) => void (c.hero.name = "v1")) });
    await put({ baseRevision: 1, content: content((c) => void (c.hero.name = "v2")) });
    await put({ baseRevision: 2, content: content((c) => void (c.hero.name = "v3")) });

    const list = await bodyOf(await h.api.adminHistory(request("/api/admin/history", { cookie })));
    expect(list.versions.map((v: { revision: number }) => v.revision)).toEqual([2, 1]);
    expect(list.versions[0]).not.toHaveProperty("content");

    const one = await bodyOf(await h.api.adminHistory(request(`/api/admin/history?id=${list.versions[1].id}`, { cookie })));
    expect(one.version.revision).toBe(1);
    expect(one.version.content.hero.name).toBe("v1");

    expect((await h.api.adminHistory(request("/api/admin/history?id=abc", { cookie }))).status).toBe(400);
    expect((await h.api.adminHistory(request("/api/admin/history?id=999999", { cookie }))).status).toBe(404);
    expect((await h.api.adminHistory(request(`/api/admin/history?id=${list.versions[1].id}`))).status).toBe(401);
  });

  it("restaurar torna essa versão a atual, sem criar uma nova e sem apagar nenhuma outra", async () => {
    await put({ baseRevision: 0, content: content((c) => void (c.hero.name = "v1")) });
    await put({ baseRevision: 1, content: content((c) => void (c.hero.name = "v2")) });
    await put({ baseRevision: 2, content: content((c) => void (c.hero.name = "v3")) });
    await put({ baseRevision: 3, content: content((c) => void (c.hero.name = "v4")) });

    const revisions = async () =>
      (await bodyOf(await h.api.adminHistory(request("/api/admin/history", { cookie })))).versions.map((v: { revision: number }) => v.revision);
    expect(await revisions()).toEqual([3, 2, 1]);
    const list = await bodyOf(await h.api.adminHistory(request("/api/admin/history", { cookie })));
    const target = list.versions.find((v: { revision: number }) => v.revision === 2);

    const restored = await h.api.adminHistory(
      request("/api/admin/history", { method: "POST", cookie, json: { historyId: target.id, baseRevision: 4 } }),
    );
    expect(restored.status).toBe(200);
    const restoredBody = await bodyOf(restored);
    expect(restoredBody.revision).toBe(2);
    expect(restoredBody.content.hero.name).toBe("v2");

    const after = await bodyOf(await h.api.publicContent(request("/api/content")));
    expect(after.content.hero.name).toBe("v2");
    expect(after.revision).toBe(2);

    // nenhuma versão se perde: a 4 (que estava atual) passa para o histórico; a 2 sai porque é a atual
    expect(await revisions()).toEqual([4, 3, 1]);
    const v4 = (await bodyOf(await h.api.adminHistory(request("/api/admin/history", { cookie })))).versions[0];
    const v4body = await bodyOf(await h.api.adminHistory(request(`/api/admin/history?id=${v4.id}`, { cookie })));
    expect(v4body.version.content.hero.name).toBe("v4");

    // o número de versão nunca recua nem se repete
    const next = await put({ baseRevision: 2, content: content((c) => void (c.hero.name = "v5")) });
    expect((await bodyOf(next)).revision).toBe(5);
    expect(await revisions()).toEqual([4, 3, 2, 1]);

    // e é possível voltar à 4 depois
    const again = (await bodyOf(await h.api.adminHistory(request("/api/admin/history", { cookie })))).versions[0];
    const back = await h.api.adminHistory(
      request("/api/admin/history", { method: "POST", cookie, json: { historyId: again.id, baseRevision: 5 } }),
    );
    expect((await bodyOf(back)).content.hero.name).toBe("v4");
    expect(await revisions()).toEqual([5, 3, 2, 1]);
  });

  it("só o admin apaga versões, uma a uma", async () => {
    await put({ baseRevision: 0, content: content((c) => void (c.hero.name = "v1")) });
    await put({ baseRevision: 1, content: content((c) => void (c.hero.name = "v2")) });
    await put({ baseRevision: 2, content: content((c) => void (c.hero.name = "v3")) });
    const list = await bodyOf(await h.api.adminHistory(request("/api/admin/history", { cookie })));
    const [newer, older] = list.versions;

    const del = (json: unknown, withCookie = true) =>
      h.api.adminHistory(request("/api/admin/history", { method: "DELETE", cookie: withCookie ? cookie : undefined, json }));
    expect((await del({ historyId: older.id }, false)).status).toBe(401);
    expect((await del({ historyId: "x" })).status).toBe(400);
    expect((await del({ historyId: 999999 })).status).toBe(404);
    expect((await h.api.adminHistory(request("/api/admin/history", { method: "DELETE", cookie, json: { historyId: older.id }, origin: "https://evil.example" }))).status).toBe(403);

    expect((await del({ historyId: older.id })).status).toBe(200);
    const after = await bodyOf(await h.api.adminHistory(request("/api/admin/history", { cookie })));
    expect(after.versions.map((v: { id: number }) => v.id)).toEqual([newer.id]);
    // o conteúdo atual não é afetado
    expect((await bodyOf(await h.api.publicContent(request("/api/content")))).content.hero.name).toBe("v3");
  });

  it("restaurar com uma revisão desatualizada dá conflito e não altera nada", async () => {
    await put({ baseRevision: 0, content: content((c) => void (c.hero.name = "v1")) });
    await put({ baseRevision: 1, content: content((c) => void (c.hero.name = "v2")) });
    const list = await bodyOf(await h.api.adminHistory(request("/api/admin/history", { cookie })));
    const response = await h.api.adminHistory(
      request("/api/admin/history", { method: "POST", cookie, json: { historyId: list.versions[0].id, baseRevision: 1 } }),
    );
    expect(response.status).toBe(409);
    const after = await bodyOf(await h.api.publicContent(request("/api/content")));
    expect(after.revision).toBe(2);
    expect(after.content.hero.name).toBe("v2");
  });

  it("exige admin e trata versões inexistentes", async () => {
    expect((await h.api.adminHistory(request("/api/admin/history"))).status).toBe(401);
    const missing = await h.api.adminHistory(
      request("/api/admin/history", { method: "POST", cookie, json: { historyId: 999999, baseRevision: 0 } }),
    );
    expect(missing.status).toBe(404);
  });

  it("mantém no máximo 30 versões", async () => {
    let revision = 0;
    for (let i = 0; i < 35; i += 1) {
      const response = await put({ baseRevision: revision, content: content((c) => void (c.hero.name = `v${i}`)) });
      expect(response.status).toBe(200);
      revision = (await bodyOf(response)).revision;
    }
    const { count } = await h.deps.admin.from("site_content_history").select("*", { count: "exact", head: true });
    expect(count).toBe(30);
  });
});

describe("uploads", () => {
  const upload = (body: BodyInit | null, options: { cookie?: string | null; origin?: string | null } = {}) =>
    h.api.upload(
      request("/api/admin/upload", {
        method: "POST",
        body,
        cookie: options.cookie === null ? undefined : (options.cookie ?? cookie),
        origin: options.origin,
        headers: { "content-type": "application/octet-stream" },
      }),
    );

  it("exige autenticação", async () => {
    expect((await upload(TINY_PNG, { cookie: null })).status).toBe(401);
  });

  it("guarda uma imagem válida e devolve um URL público que funciona", async () => {
    const response = await upload(TINY_PNG);
    expect(response.status).toBe(201);
    const body = await bodyOf(response);
    expect(body.contentType).toBe("image/png");
    expect(body.url).toMatch(/\/storage\/v1\/object\/public\/site-media\/uploads\/\d{4}\/[0-9a-f-]{36}\.png$/);

    const fetched = await fetch(body.url);
    expect(fetched.status).toBe(200);
    expect(fetched.headers.get("content-type")).toBe("image/png");
  });

  it("o URL devolvido é aceite pelo schema de conteúdo", async () => {
    const { url } = await bodyOf(await upload(TINY_PNG));
    const response = await put({ baseRevision: 0, content: content((c) => void (c.about.photo.src = url)) });
    expect(response.status).toBe(200);
  });

  it("deteta o tipo pelos bytes e ignora o nome/Content-Type do cliente", async () => {
    const response = await h.api.upload(
      request("/api/admin/upload", {
        method: "POST",
        cookie,
        body: TINY_PNG,
        headers: { "content-type": "image/jpeg", "x-file-name": "../../evil.svg" },
      }),
    );
    expect(response.status).toBe(201);
    expect((await bodyOf(response)).url).not.toContain("evil");
  });

  it.each([
    ["SVG (pode conter scripts)", '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],
    ["HTML disfarçado", "<html><script>alert(1)</script></html>"],
    ["executável", "MZ\x90\x00 programa"],
    ["texto com extensão de imagem", "isto não é um PNG"],
  ])("recusa %s", async (_name, content) => {
    expect((await upload(new TextEncoder().encode(content))).status).toBe(415);
  });

  it("recusa ficheiros vazios, enormes e origem externa", async () => {
    expect((await upload(new Uint8Array())).status).toBe(400);
    const big = new Uint8Array(4 * 1024 * 1024 + 1);
    big.set(TINY_PNG);
    expect((await upload(big)).status).toBe(413);
    expect((await upload(TINY_PNG, { origin: "https://evil.example" })).status).toBe(403);
  });

  it("aceita PDF (para o CV)", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
    const response = await upload(pdf);
    expect(response.status).toBe(201);
    expect((await bodyOf(response)).contentType).toBe("application/pdf");
  });
});

describe("cookies de sessão entre pedidos", () => {
  it("o cookie devolvido no login é o que as rotas admin aceitam", async () => {
    const response = await h.api.login(
      request("/api/auth/login", { method: "POST", json: { email: h.adminEmail, password: TEST_PASSWORD }, ip: "203.0.113.9" }),
    );
    const fresh = cookieFrom(response);
    expect((await h.api.adminContent(request("/api/admin/content", { cookie: fresh }))).status).toBe(200);
  });
});
