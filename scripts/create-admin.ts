/**
 * Cria (ou repõe a palavra-passe de) o utilizador admin no Supabase.
 * A palavra-passe é pedida no terminal (escondida) e nunca é guardada em ficheiros.
 *
 * Uso:  npm run admin:create
 */
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";
import { readEnvFile, writeEnvFile } from "./lib-env.ts";

const fileEnv = readEnvFile();
const url = process.env.SUPABASE_URL ?? fileEnv.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? fileEnv.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Falta SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (corre npm run setup:local primeiro).");
  process.exit(1);
}

const askHidden = (question: string): Promise<string> =>
  new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    let value = "";
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (char: string) => {
      for (const c of char) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode?.(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (c === "\u0003") process.exit(130); // Ctrl+C
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on("data", onData);
  });

const rl = createInterface({ input: process.stdin, output: process.stdout });
const email = (process.argv[2] ?? (await rl.question("Email do admin: "))).trim().toLowerCase();
rl.close();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Email inválido.");
  process.exit(1);
}

const password = await askHidden("Palavra-passe (mín. 12 caracteres): ");
const confirm = await askHidden("Repete a palavra-passe: ");
if (password !== confirm) {
  console.error("As palavras-passe não coincidem.");
  process.exit(1);
}
if (password.length < 12) {
  console.error("A palavra-passe tem de ter pelo menos 12 caracteres.");
  process.exit(1);
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: list, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (listError) {
  console.error("Falha a contactar o Supabase:", listError.message);
  process.exit(1);
}

const existing = list.users.find((user) => user.email?.toLowerCase() === email);
const result = existing
  ? await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true })
  : await admin.auth.admin.createUser({ email, password, email_confirm: true });

if (result.error) {
  console.error("Não foi possível guardar o utilizador:", result.error.message);
  process.exit(1);
}

if (url.includes("127.0.0.1") || url.includes("localhost")) writeEnvFile({ ADMIN_EMAIL: email });
console.log(existing ? "Palavra-passe atualizada." : "Admin criado.");
console.log(`Define ADMIN_EMAIL=${email} nas variáveis de ambiente do servidor (Vercel).`);
