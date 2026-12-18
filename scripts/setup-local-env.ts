/**
 * Cria/atualiza o .env.local com as chaves do Supabase LOCAL (docker).
 * Uso: npm run setup:local
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readEnvFile, writeEnvFile } from "./lib-env.ts";

const raw = execFileSync("npx", ["supabase", "status", "-o", "env"], {
  encoding: "utf8",
  shell: process.platform === "win32",
});

const status: Record<string, string> = {};
for (const line of raw.split(/\r?\n/)) {
  const match = /^([A-Z0-9_]+)="?(.*?)"?$/.exec(line.trim());
  if (match) status[match[1]!] = match[2]!;
}

const apiUrl = status.API_URL;
const anon = status.ANON_KEY;
const service = status.SERVICE_ROLE_KEY;
if (!apiUrl || !anon || !service) {
  console.error("Não consegui ler as chaves. O Supabase local está ligado? (npm run supabase:start)");
  process.exit(1);
}

const existing = readEnvFile();
writeEnvFile({
  SUPABASE_URL: apiUrl,
  SUPABASE_ANON_KEY: anon,
  SUPABASE_SERVICE_ROLE_KEY: service,
  SESSION_SECRET: existing.SESSION_SECRET ?? randomBytes(48).toString("base64url"),
});

console.log(".env.local atualizado com o Supabase local.");
if (!existing.ADMIN_EMAIL) {
  console.log("Próximo passo: npm run admin:create  (cria o teu utilizador admin)");
}
