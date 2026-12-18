import { config } from "dotenv";

/** Falha cedo, com uma mensagem útil, se o Supabase local não estiver pronto. */
export default async function setup(): Promise<void> {
  config({ path: ".env.local" });
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Falta o .env.local. Corre: npm run supabase:start && npm run setup:local");
  }
  try {
    const response = await fetch(`${url}/rest/v1/site_content?select=revision&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    throw new Error(
      `Supabase local indisponível em ${url} (${String(error)}). Corre: npm run supabase:start`,
    );
  }
}
