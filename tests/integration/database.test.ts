import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { defaultContent } from "../../shared/defaultContent.ts";
import { TEST_PASSWORD, TINY_PNG, createHarness, type Harness } from "./helpers.ts";

/**
 * Garante que as regras da BASE DE DADOS protegem os dados por si só,
 * mesmo que alguém use a chave pública (anon) diretamente, ignorando a nossa API.
 */
let h: Harness;
let anon: SupabaseClient;
let signedIn: SupabaseClient; // utilizador autenticado normal (não-admin)

const options = { auth: { persistSession: false, autoRefreshToken: false } } as const;

beforeAll(async () => {
  h = await createHarness();
  anon = createClient(h.env.SUPABASE_URL, h.env.SUPABASE_ANON_KEY, options);

  const email = `user-${crypto.randomUUID()}@example.test`;
  await h.deps.admin.auth.admin.createUser({ email, password: TEST_PASSWORD, email_confirm: true });
  signedIn = createClient(h.env.SUPABASE_URL, h.env.SUPABASE_ANON_KEY, options);
  const { error } = await signedIn.auth.signInWithPassword({ email, password: TEST_PASSWORD });
  if (error) throw error;

  await h.clearState();
  await h.deps.admin.from("site_content").insert({ id: 1, content: defaultContent, revision: 1 });
});

afterAll(async () => {
  await h.cleanup();
});

const clients = (): [string, () => SupabaseClient][] => [
  ["anónimo", () => anon],
  ["autenticado (não-admin)", () => signedIn],
];

describe.each(clients())("RLS como %s", (_label, client) => {
  it("NÃO pode ler nenhuma tabela (o site lê o conteúdo pela API, no servidor)", async () => {
    for (const table of ["site_content", "site_content_history", "admin_security", "login_attempts"]) {
      const { data, error } = await client().from(table).select("*");
      expect(error !== null || (data ?? []).length === 0, table).toBe(true);
    }
    // nem o email do admin (updated_by) nem colunas específicas
    const column = await client().from("site_content").select("updated_by, content, revision");
    expect(column.error !== null || (column.data ?? []).length === 0).toBe(true);
  });

  it("NÃO pode inserir, alterar nem apagar conteúdo", async () => {
    const insert = await client().from("site_content").insert({ id: 2, content: {}, revision: 1 });
    expect(insert.error).not.toBeNull();

    const update = await client().from("site_content").update({ content: { hacked: true } }).eq("id", 1).select();
    expect(update.data ?? []).toHaveLength(0);

    const remove = await client().from("site_content").delete().eq("id", 1).select();
    expect(remove.data ?? []).toHaveLength(0);

    const { data } = await h.deps.admin.from("site_content").select("content").eq("id", 1).single();
    expect(data?.content).toEqual(defaultContent);
  });

  it.each(["site_content_history", "admin_security", "login_attempts"])(
    "NÃO consegue sequer ler %s",
    async (table) => {
      const { data, error } = await client().from(table).select("*");
      // Sem GRANT: o PostgREST devolve erro de permissão (ou, no mínimo, nenhuma linha).
      expect(error !== null || (data ?? []).length === 0).toBe(true);
    },
  );

  it.each([
    ["save_site_content", { p_expected_revision: 1, p_content: { hacked: true }, p_user: "x" }],
    ["bump_admin_session_version", {}],
    ["login_clear_failures", { p_key: "x" }],
    ["login_lock_status", { p_key: "x" }],
    ["login_register_failure", { p_key: "x", p_max: 1, p_window: "1 minute", p_lock: "1 minute" }],
  ])("NÃO pode executar a função %s", async (name, args) => {
    const { error } = await client().rpc(name, args);
    expect(error).not.toBeNull();
  });

  it("NÃO pode enviar ficheiros para o Storage", async () => {
    const { error } = await client().storage.from("site-media").upload(`hack/${crypto.randomUUID()}.png`, TINY_PNG, {
      contentType: "image/png",
    });
    expect(error).not.toBeNull();
  });

  it("NÃO pode apagar ficheiros do Storage", async () => {
    const path = `uploads/test/${crypto.randomUUID()}.png`;
    const created = await h.deps.admin.storage.from("site-media").upload(path, TINY_PNG, { contentType: "image/png" });
    expect(created.error).toBeNull();

    await client().storage.from("site-media").remove([path]);
    const { data } = await h.deps.admin.storage.from("site-media").list("uploads/test");
    expect(data?.some((file) => path.endsWith(file.name))).toBe(true);
    await h.deps.admin.storage.from("site-media").remove([path]);
  });
});

describe("acesso direto ao Supabase com a chave pública", () => {
  const rest = (path: string, init: RequestInit = {}, key?: string) => {
    const token = key ?? h.env.SUPABASE_ANON_KEY;
    return fetch(`${h.env.SUPABASE_URL}${path}`, {
      ...init,
      headers: { apikey: token, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
  };

  it("o esquema da API (introspeção) não revela tabelas nem funções", async () => {
    const response = await rest("/rest/v1/");
    const schema = (await response.json()) as { paths?: Record<string, unknown>; definitions?: Record<string, unknown> };
    expect(Object.keys(schema.paths ?? {}).filter((p) => p !== "/")).toEqual([]);
    expect(Object.keys(schema.definitions ?? {})).toEqual([]);
  });

  it("não lista ficheiros nem buckets do Storage", async () => {
    const list = await rest("/storage/v1/object/list/site-media", { method: "POST", body: JSON.stringify({ prefix: "", limit: 100 }) });
    expect(list.ok ? await list.json() : []).toEqual([]);
    const buckets = await rest("/storage/v1/bucket");
    expect(buckets.ok ? await buckets.json() : []).toEqual([]);
  });

  it("não acede à API de administração do Auth nem cria contas", async () => {
    expect((await rest("/auth/v1/admin/users")).status).toBeGreaterThanOrEqual(400);
    const signup = await fetch(`${h.env.SUPABASE_URL}/auth/v1/signup`, {
      method: "POST",
      headers: { apikey: h.env.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: `probe-${crypto.randomUUID()}@example.test`, password: "Probe-Password-123!" }),
    });
    expect(signup.status).toBeGreaterThanOrEqual(400); // registos públicos desligados
  });

  it("não executa SQL nem alcança outros esquemas pela API", async () => {
    expect((await rest("/rest/v1/rpc/pg_sleep", { method: "POST", body: JSON.stringify({ seconds: 0 }) })).status).toBeGreaterThanOrEqual(400);
    for (const table of ["users", "identities"]) {
      const response = await rest(`/rest/v1/${table}?select=*`, { headers: { "Accept-Profile": "auth" } });
      expect(response.status, table).toBeGreaterThanOrEqual(400);
    }
    const storageObjects = await rest("/rest/v1/objects?select=*", { headers: { "Accept-Profile": "storage" } });
    expect(storageObjects.status).toBeGreaterThanOrEqual(400);
  });

  it("os ficheiros públicos servem-se com o tipo certo (nunca como página)", async () => {
    const path = `uploads/test/${crypto.randomUUID()}.png`;
    expect((await h.deps.admin.storage.from("site-media").upload(path, TINY_PNG, { contentType: "image/png" })).error).toBeNull();
    const { data } = h.deps.admin.storage.from("site-media").getPublicUrl(path);
    const file = await fetch(data.publicUrl);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/png");
    await h.deps.admin.storage.from("site-media").remove([path]);
  });
});

describe("regras da base de dados", () => {
  it("só existe uma linha de conteúdo (id = 1)", async () => {
    const { error } = await h.deps.admin.from("site_content").insert({ id: 2, content: {}, revision: 1 });
    expect(error).not.toBeNull();
  });

  it("o conteúdo tem de ser um objeto JSON", async () => {
    await h.deps.admin.from("site_content").delete().eq("id", 1);
    const { error } = await h.deps.admin.from("site_content").insert({ id: 1, content: [1, 2], revision: 1 });
    expect(error).not.toBeNull();
    await h.deps.admin.from("site_content").insert({ id: 1, content: defaultContent, revision: 1 });
  });

  it("o bucket é público para leitura e limita tipo e tamanho", async () => {
    const { data } = await h.deps.admin.storage.getBucket("site-media");
    expect(data?.public).toBe(true);
    expect(data?.file_size_limit).toBe(4 * 1024 * 1024);
    expect(data?.allowed_mime_types).toEqual(
      expect.arrayContaining(["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"]),
    );
    expect(data?.allowed_mime_types).not.toContain("image/svg+xml");
  });

  it("o Storage recusa SVG mesmo com a service key (defesa em profundidade)", async () => {
    const { error } = await h.deps.admin.storage
      .from("site-media")
      .upload(`uploads/test/${crypto.randomUUID()}.svg`, new TextEncoder().encode("<svg/>"), { contentType: "image/svg+xml" });
    expect(error).not.toBeNull();
  });
});
