import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";
import { createApi, createDeps, type Api, type ApiDeps } from "../../api/_lib/app.ts";
import { parseEnv, type Env } from "../../api/_lib/env.ts";

config({ path: ".env.local" });

export const ORIGIN = "http://localhost:5173";
export const TEST_PASSWORD = `Pw-${randomBytes(12).toString("hex")}`;

export interface Harness {
  env: Env;
  deps: ApiDeps;
  api: Api;
  adminEmail: string;
  /** Faz login como admin e devolve o cookie pronto a enviar. */
  loginCookie: (ip?: string) => Promise<string>;
  clearState: () => Promise<void>;
  cleanup: () => Promise<void>;
}

/** Cria um admin de teste isolado (email aleatório) e uma API ligada ao Supabase local. */
export const createHarness = async (overrides: { now?: () => Date } = {}): Promise<Harness> => {
  const adminEmail = `admin-${randomUUID()}@example.test`;
  const env = parseEnv({ ...process.env, ADMIN_EMAIL: adminEmail });
  const deps: ApiDeps = { ...createDeps(env), ...overrides };
  const api = createApi(deps);

  const created = await deps.admin.auth.admin.createUser({
    email: adminEmail,
    password: TEST_PASSWORD,
    email_confirm: true,
  });
  if (created.error) throw created.error;
  const userId = created.data.user.id;

  const clearState = async () => {
    await deps.admin.from("site_content").delete().eq("id", 1);
    await deps.admin.from("site_content_history").delete().gte("id", 0);
    await deps.admin.from("login_attempts").delete().neq("key", "");
  };

  const loginCookie = async (ip = `10.0.0.${Math.floor(Math.random() * 250) + 1}`) => {
    const response = await api.login(
      request("/api/auth/login", { method: "POST", json: { email: adminEmail, password: TEST_PASSWORD }, ip }),
    );
    if (response.status !== 200) throw new Error(`login de teste falhou: ${response.status}`);
    return cookieFrom(response);
  };

  return {
    env,
    deps,
    api,
    adminEmail,
    loginCookie,
    clearState,
    cleanup: async () => {
      await clearState();
      await deps.admin.auth.admin.deleteUser(userId);
    },
  };
};

interface RequestOptions {
  method?: string;
  json?: unknown;
  body?: BodyInit | null;
  headers?: Record<string, string>;
  cookie?: string;
  ip?: string;
  origin?: string | null;
  /** Origem base do pedido (por omissão http://localhost:5173). */
  base?: string;
}

export const request = (path: string, options: RequestOptions = {}): Request => {
  const headers = new Headers(options.headers);
  const base = options.base ?? ORIGIN;
  const origin = options.origin === undefined ? base : options.origin;
  if (origin) headers.set("origin", origin);
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.ip) headers.set("x-real-ip", options.ip);

  let body: BodyInit | null = options.body ?? null;
  if (options.json !== undefined) {
    body = JSON.stringify(options.json);
    headers.set("content-type", "application/json");
  }
  return new Request(`${base}${path}`, { method: options.method ?? "GET", headers, body });
};

export const cookieFrom = (response: Response): string => {
  const raw = response.headers.getSetCookie()[0];
  if (!raw) throw new Error("A resposta não definiu cookie");
  return raw.split(";")[0]!;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const bodyOf = async <T = Record<string, any>>(response: Response): Promise<T> =>
  (await response.json()) as T;

/** PNG mínimo válido (1x1). */
export const TINY_PNG = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  ),
);
