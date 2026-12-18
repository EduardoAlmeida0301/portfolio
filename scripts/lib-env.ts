import { existsSync, readFileSync, writeFileSync } from "node:fs";

export const ENV_FILE = ".env.local";

/** Lê um ficheiro .env simples (CHAVE=valor, com aspas opcionais). */
export const readEnvFile = (file = ENV_FILE): Record<string, string> => {
  if (!existsSync(file)) return {};
  const values: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    values[match[1]!] = match[2]!.replace(/^"(.*)"$/, "$1");
  }
  return values;
};

/** Atualiza/acrescenta chaves preservando as restantes. */
export const writeEnvFile = (updates: Record<string, string>, file = ENV_FILE): void => {
  const merged = { ...readEnvFile(file), ...updates };
  const body = Object.entries(merged)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  writeFileSync(file, `${body}\n`, { mode: 0o600 });
};
