/**
 * Guarda o perfil fictício de demonstração na base de dados local.
 * (Os testes automáticos limpam o conteúdo; isto repõe-no.)
 *
 *   npm run seed:demo
 */
import { createClient } from "@supabase/supabase-js";
import { defaultContent } from "../shared/defaultContent.ts";
import { readEnvFile } from "./lib-env.ts";

const env = readEnvFile();
const url = env.SUPABASE_URL ?? process.env.SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Falta o .env.local (npm run setup:local).");
  process.exit(1);
}
const host = new URL(url).hostname;
if (host !== "127.0.0.1" && host !== "localhost") {
  console.error(`Por segurança só corre no Supabase local, não em ${host}.`);
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
await admin.from("site_content").delete().eq("id", 1);
await admin.from("site_content_history").delete().gte("id", 0);
const { error } = await admin.rpc("save_site_content", { p_expected_revision: 0, p_content: defaultContent, p_user: "demo-seed" });
if (error) throw error;
console.log("Perfil fictício guardado na base de dados local.");
