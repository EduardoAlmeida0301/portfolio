import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test as base, type Page } from "@playwright/test";
import { defaultContent } from "../shared/defaultContent";
import { loadCredentials } from "./credentials";

/** Conteúdo neutro por omissão: os testes não dependem de dados pessoais. */
export const site = defaultContent;
export const firstProject = site.projects[0]!;
export const mixedCaseProject = site.projects.find((p) => p.id !== p.id.toLowerCase())!;

export const credentials = loadCredentials();

export const db = (): SupabaseClient =>
  createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

/** Volta ao estado inicial: conteúdo por omissão, sem histórico nem bloqueios de login. */
export const resetDatabase = async (): Promise<void> => {
  const admin = db();
  await admin.from("site_content").delete().eq("id", 1);
  await admin.from("site_content_history").delete().gte("id", 0);
  await admin.from("login_attempts").delete().neq("key", "");
  await admin.rpc("bump_admin_session_version");
};

/** Publica o conteúdo de demonstração: sem conteúdo guardado o site público fica indisponível. */
export const publishContent = async (): Promise<void> => {
  const { error } = await db().rpc("save_site_content", { p_expected_revision: 0, p_content: site, p_user: "e2e" });
  if (error) throw new Error(error.message);
};

export const login = async (page: Page, password = credentials.password): Promise<void> => {
  await page.goto("/admin");
  await page.getByLabel("Email").fill(credentials.email);
  await page.getByLabel("Palavra-passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
};

export const openAdmin = async (page: Page, section?: string): Promise<void> => {
  await login(page);
  await expect(page.getByRole("heading", { name: "Administração" })).toBeVisible();
  if (section) await page.getByRole("navigation", { name: "Secções" }).getByRole("button", { name: section }).click();
};

export const save = async (page: Page): Promise<void> => {
  await page.getByTestId("save-button").click();
  await expect(page.getByTestId("save-status")).toHaveText("Tudo guardado");
};

/** Falha o teste se aparecerem erros na consola, violações de CSP ou pedidos falhados. */
export const test = base.extend<{ watch: { errors: string[] } }>({
  watch: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() !== "error") return;
        const text = message.text();
        // Respostas HTTP 4xx/5xx intencionais dos testes aparecem como "Failed to load resource".
        if (/Failed to load resource/.test(text)) return;
        // Tentar pôr o site dentro de uma frame de outro site tem de ser recusado pelo browser.
        if (/frame-ancestors|Refused to (display|frame)/.test(text)) return;
        errors.push(`console: ${text}`);
      });
      await use({ errors });
      expect(errors, "erros de JavaScript/CSP na página").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
