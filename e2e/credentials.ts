import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export interface E2ECredentials {
  email: string;
  password: string;
  sessionSecret: string;
}

const file = path.resolve("e2e/.state/credentials.json");

/**
 * Credenciais de teste geradas ao acaso (nunca fixas no código) e guardadas num
 * ficheiro ignorado pelo git, para o servidor, o setup e os testes usarem as mesmas.
 */
export const loadCredentials = (): E2ECredentials => {
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as E2ECredentials;
  const credentials: E2ECredentials = {
    email: `e2e-${randomBytes(4).toString("hex")}@example.test`,
    password: `E2e-${randomBytes(12).toString("hex")}`,
    sessionSecret: randomBytes(48).toString("base64url"),
  };
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(credentials), { mode: 0o600 });
  return credentials;
};
