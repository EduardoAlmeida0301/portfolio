import { createClient } from "@supabase/supabase-js";
import { loadCredentials } from "./credentials";

/** Cria (ou repõe) o admin de teste. Recusa correr contra qualquer Supabase que não seja local. */
export default async function globalSetup(): Promise<void> {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Falta o .env.local (npm run supabase:start && npm run setup:local).");

  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`Os testes E2E só podem correr contra o Supabase LOCAL, não contra ${host}.`);
  }

  const { email, password } = loadCredentials();
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw error;

  const existing = data.users.find((user) => user.email === email);
  const result = existing
    ? await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true })
    : await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (result.error) throw result.error;
}
