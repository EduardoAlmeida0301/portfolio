/**
 * Lógica da API (independente da plataforma).
 * Cada handler recebe um `Request` web standard e devolve um `Response`.
 */
import { createHmac, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { defaultContent } from "../../shared/defaultContent.js";
import {
  MAX_CONTENT_BYTES,
  siteContentSchema,
  type ContentEnvelope,
  type SiteContent,
} from "../../shared/content.js";
import type { Env } from "./env.js";
import {
  ApiError,
  assertMethod,
  assertSameOrigin,
  clientIp,
  isSecureRequest,
  json,
  parseCookies,
  readBody,
  readJson,
  safely,
  serializeCookie,
} from "./http.js";
import { MAX_UPLOAD_BYTES, detectMediaType, extensionFor } from "./media.js";
import {
  SESSION_TTL_SECONDS,
  createSessionToken,
  sessionCookieName,
  verifySessionToken,
} from "./session.js";

export const MEDIA_BUCKET = "site-media";

/** Limites do login: por IP e por conta. Ao atingir `max` falhas na janela, bloqueia `lockMinutes`. */
export const LOGIN_LIMITS = {
  ip: { max: 8 },
  account: { max: 20 },
  windowMinutes: 15,
  lockMinutes: 15,
} as const;

export interface ApiDeps {
  env: Env;
  /** Cliente com a service key. Só existe no servidor. */
  admin: SupabaseClient;
  /** Cliente anónimo (novo em cada chamada). Só serve para verificar palavras-passe; não lê dados. */
  anon: () => SupabaseClient;
  now?: () => Date;
}

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
} as const;

export const createDeps = (env: Env): ApiDeps => ({
  env,
  admin: createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, clientOptions),
  anon: () => createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, clientOptions),
});

/* -------------------------------------------------------------------------- */
/* Corpos de pedido                                                           */
/* -------------------------------------------------------------------------- */

const loginBody = z.object({
  email: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(256),
});

const saveBody = z.object({
  baseRevision: z.number().int().min(0),
  content: z.unknown(),
});

const deleteBody = z.object({ historyId: z.number().int().min(1) });

const restoreBody = z.object({
  historyId: z.number().int().min(1),
  baseRevision: z.number().int().min(0),
});

/* -------------------------------------------------------------------------- */
/* Fábrica de handlers                                                        */
/* -------------------------------------------------------------------------- */

interface StoredRow {
  content: unknown;
  revision: number;
  updated_at: string;
}

export const createApi = (deps: ApiDeps) => {
  const { env, admin } = deps;
  const now = deps.now ?? (() => new Date());
  const adminEmail = env.ADMIN_EMAIL.toLowerCase();

  const hmac = (value: string): string => createHmac("sha256", env.SESSION_SECRET).update(value).digest("hex");

  /* ------------------------------ conteúdo --------------------------------- */

  /**
   * Para o painel de administração: valida o que veio da BD; se não houver nada ou
   * estiver corrompido, parte do default para se poder corrigir. O público nunca o vê.
   */
  const toEnvelope = (row: StoredRow | null): ContentEnvelope => {
    if (!row) return { revision: 0, updatedAt: null, content: defaultContent };
    const parsed = siteContentSchema.safeParse(row.content);
    if (!parsed.success) {
      console.error("[api] conteúdo guardado falhou a validação; a usar o default");
      return { revision: row.revision, updatedAt: row.updated_at, content: defaultContent };
    }
    return { revision: row.revision, updatedAt: row.updated_at, content: parsed.data };
  };

  const fetchRow = async (client: SupabaseClient): Promise<StoredRow | null> => {
    const { data, error } = await client
      .from("site_content")
      .select("content, revision, updated_at")
      .eq("id", 1)
      .maybeSingle();
    if (error) throw new ApiError(503, "storage_unavailable", "Base de dados indisponível.");
    return data as StoredRow | null;
  };

  const loadContent = async (client: SupabaseClient): Promise<ContentEnvelope> => toEnvelope(await fetchRow(client));

  /** Guarda o conteúdo (validado) com controlo de concorrência. */
  const saveContent = async (
    baseRevision: number,
    candidate: unknown,
    userEmail: string,
  ): Promise<ContentEnvelope> => {
    const parsed = siteContentSchema.safeParse(candidate);
    if (!parsed.success) {
      throw new ApiError(422, "validation_failed", "O conteúdo tem erros.", {
        issues: parsed.error.issues.slice(0, 50).map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    // Round-trip JSON: remove `undefined` e garante um documento limpo.
    const clean = JSON.parse(JSON.stringify(parsed.data)) as SiteContent;
    if (new TextEncoder().encode(JSON.stringify(clean)).byteLength > MAX_CONTENT_BYTES) {
      throw new ApiError(413, "payload_too_large", "O conteúdo é demasiado grande.");
    }

    const { data, error } = await admin.rpc("save_site_content", {
      p_expected_revision: baseRevision,
      p_content: clean,
      p_user: userEmail,
    });

    if (error) {
      if (error.code === "PT409" || error.message === "revision_conflict") {
        const current = await loadContent(admin);
        throw new ApiError(409, "revision_conflict", "O conteúdo foi alterado noutro sítio.", {
          currentRevision: current.revision,
        });
      }
      console.error("[api] falha ao guardar conteúdo:", error.message);
      throw new ApiError(503, "storage_unavailable", "Não foi possível guardar.");
    }

    const row = (Array.isArray(data) ? data[0] : data) as { revision: number; updated_at: string } | undefined;
    if (!row) throw new ApiError(503, "storage_unavailable", "Não foi possível guardar.");
    return { revision: row.revision, updatedAt: row.updated_at, content: clean };
  };

  /* ------------------------------ autenticação ----------------------------- */

  const requireAdmin = async (req: Request): Promise<{ email: string }> => {
    const unauthorized = new ApiError(401, "unauthorized", "Sessão inválida ou expirada.");
    const cookie = parseCookies(req.headers.get("cookie"))[sessionCookieName(isSecureRequest(req))];
    if (!cookie) throw unauthorized;

    const claims = await verifySessionToken(cookie, env.SESSION_SECRET, now());
    if (!claims || claims.email !== adminEmail) throw unauthorized;

    const { data, error } = await admin.from("admin_security").select("session_version").eq("id", 1).maybeSingle();
    if (error) throw new ApiError(503, "storage_unavailable", "Base de dados indisponível.");
    if (!data || data.session_version !== claims.version) throw unauthorized;

    return { email: claims.email };
  };

  const lockedUntil = async (keys: string[]): Promise<Date | null> => {
    let latest: Date | null = null;
    for (const key of keys) {
      const { data, error } = await admin.rpc("login_lock_status", { p_key: key });
      if (error) throw new ApiError(503, "storage_unavailable", "Base de dados indisponível.");
      if (typeof data === "string") {
        const until = new Date(data);
        if (!latest || until > latest) latest = until;
      }
    }
    return latest;
  };

  const registerFailure = async (key: string, max: number): Promise<void> => {
    const { error } = await admin.rpc("login_register_failure", {
      p_key: key,
      p_max: max,
      p_window: `${LOGIN_LIMITS.windowMinutes} minutes`,
      p_lock: `${LOGIN_LIMITS.lockMinutes} minutes`,
    });
    if (error) console.error("[api] falha a registar tentativa de login:", error.message);
  };

  const login = safely(async (req) => {
    assertMethod(req, ["POST"]);
    assertSameOrigin(req);

    const parsed = loginBody.safeParse(await readJson(req, 4 * 1024));
    if (!parsed.success) throw new ApiError(400, "invalid_request", "Indica o email e a palavra-passe.");

    const email = parsed.data.email.toLowerCase();
    const ipKey = `ip:${hmac(clientIp(req))}`;
    const accountKey = `acct:${hmac(email)}`;

    const locked = await lockedUntil([ipKey, accountKey]);
    if (locked) {
      const retryAfter = Math.max(1, Math.ceil((locked.getTime() - now().getTime()) / 1000));
      throw new ApiError(
        429,
        "too_many_attempts",
        "Demasiadas tentativas. Tenta novamente mais tarde.",
        { retryAfterSeconds: retryAfter },
        { "Retry-After": String(retryAfter) },
      );
    }

    const { data, error } = await deps.anon().auth.signInWithPassword({ email, password: parsed.data.password });

    // Erros de infraestrutura não contam como tentativa falhada.
    if (error && (!error.status || error.status >= 500)) {
      throw new ApiError(503, "auth_unavailable", "Serviço de autenticação indisponível.");
    }

    const accessToken = data?.session?.access_token;
    const isAdmin = !error && data?.user?.email?.toLowerCase() === adminEmail;

    // A sessão do Supabase não é usada: o servidor emite a sua própria. Revoga-se de imediato.
    if (accessToken) await admin.auth.admin.signOut(accessToken).catch(() => undefined);

    if (!isAdmin) {
      await Promise.all([registerFailure(ipKey, LOGIN_LIMITS.ip.max), registerFailure(accountKey, LOGIN_LIMITS.account.max)]);
      // Mesma resposta para "email inexistente", "password errada" e "não é admin".
      throw new ApiError(401, "invalid_credentials", "Email ou palavra-passe incorretos.");
    }

    await admin.rpc("login_clear_failures", { p_key: accountKey });

    const { data: security, error: securityError } = await admin
      .from("admin_security")
      .select("session_version")
      .eq("id", 1)
      .single();
    if (securityError || !security) throw new ApiError(503, "storage_unavailable", "Base de dados indisponível.");

    const token = await createSessionToken({ email, version: security.session_version as number }, env.SESSION_SECRET, now());
    const secure = isSecureRequest(req);
    return json(
      200,
      { authenticated: true, email },
      { "Set-Cookie": serializeCookie(sessionCookieName(secure), token, { maxAgeSeconds: SESSION_TTL_SECONDS, secure }) },
    );
  });

  const logout = safely(async (req) => {
    assertMethod(req, ["POST"]);
    assertSameOrigin(req);

    // Se a sessão for válida, revoga TODAS as sessões (inclui outros dispositivos).
    try {
      await requireAdmin(req);
      await admin.rpc("bump_admin_session_version");
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    }

    const secure = isSecureRequest(req);
    return json(204, null, { "Set-Cookie": serializeCookie(sessionCookieName(secure), "", { maxAgeSeconds: 0, secure }) });
  });

  const session = safely(async (req) => {
    assertMethod(req, ["GET"]);
    try {
      const { email } = await requireAdmin(req);
      return json(200, { authenticated: true, email });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return json(200, { authenticated: false });
      throw error;
    }
  });

  /* ------------------------------- conteúdo -------------------------------- */

  const publicContent = safely(async (req) => {
    assertMethod(req, ["GET"]);
    const row = await fetchRow(admin);
    // Sem conteúdo válido o site mostra "indisponível", nunca o perfil de demonstração.
    if (!row || !siteContentSchema.safeParse(row.content).success) {
      console.error("[api] sem conteúdo válido para publicar");
      throw new ApiError(503, "content_unavailable", "Conteúdo indisponível.");
    }
    return json(200, toEnvelope(row), {
      // Browsers reconfirmam sempre; só a CDN da Vercel guarda 30 s (e serve versão antiga enquanto atualiza).
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Vercel-CDN-Cache-Control": "max-age=30, stale-while-revalidate=300",
    });
  });

  const adminContent = safely(async (req) => {
    assertMethod(req, ["GET", "PUT"]);
    assertSameOrigin(req);
    const { email } = await requireAdmin(req);

    if (req.method === "GET") return json(200, await loadContent(admin));

    const body = saveBody.safeParse(await readJson(req, MAX_CONTENT_BYTES + 4 * 1024));
    if (!body.success) throw new ApiError(400, "invalid_request", "Pedido inválido.");
    return json(200, await saveContent(body.data.baseRevision, body.data.content, email));
  });

  const adminHistory = safely(async (req) => {
    assertMethod(req, ["GET", "POST", "DELETE"]);
    assertSameOrigin(req);
    await requireAdmin(req);

    // Apagar uma versão do histórico (só o admin, só quando quiser).
    if (req.method === "DELETE") {
      const body = deleteBody.safeParse(await readJson(req, 1024));
      if (!body.success) throw new ApiError(400, "invalid_request", "Pedido inválido.");
      const { data, error } = await admin.from("site_content_history").delete().eq("id", body.data.historyId).select("id");
      if (error) throw new ApiError(503, "storage_unavailable", "Base de dados indisponível.");
      if (!data || data.length === 0) throw new ApiError(404, "not_found", "Versão não encontrada.");
      return json(200, { deleted: body.data.historyId });
    }

    if (req.method === "GET") {
      const idParam = new URL(req.url).searchParams.get("id");

      // Uma versão completa (para comparar com a atual).
      if (idParam !== null) {
        if (!/^[0-9]{1,15}$/.test(idParam)) throw new ApiError(400, "invalid_request", "Pedido inválido.");
        const { data, error } = await admin
          .from("site_content_history")
          .select("id, revision, saved_at, saved_by, content")
          .eq("id", Number(idParam))
          .maybeSingle();
        if (error) throw new ApiError(503, "storage_unavailable", "Base de dados indisponível.");
        if (!data) throw new ApiError(404, "not_found", "Versão não encontrada.");
        return json(200, { version: data });
      }

      const { data, error } = await admin
        .from("site_content_history")
        .select("id, revision, saved_at, saved_by")
        .order("revision", { ascending: false })
        .limit(30);
      if (error) throw new ApiError(503, "storage_unavailable", "Base de dados indisponível.");
      return json(200, { versions: data ?? [] });
    }

    // Restaurar: a versão escolhida passa a ser a atual (não cria uma nova); a que estava atual vai para o histórico e nada é apagado.
    const body = restoreBody.safeParse(await readJson(req, 1024));
    if (!body.success) throw new ApiError(400, "invalid_request", "Pedido inválido.");

    const { data: version, error: readError } = await admin
      .from("site_content_history")
      .select("content")
      .eq("id", body.data.historyId)
      .maybeSingle();
    if (readError) throw new ApiError(503, "storage_unavailable", "Base de dados indisponível.");
    if (!version) throw new ApiError(404, "not_found", "Versão não encontrada.");

    const parsed = siteContentSchema.safeParse(version.content);
    if (!parsed.success) {
      throw new ApiError(422, "version_incompatible", "Esta versão já não é compatível com o site atual.");
    }

    const { data, error } = await admin.rpc("restore_site_content", {
      p_history_id: body.data.historyId,
      p_expected_revision: body.data.baseRevision,
    });
    if (error) {
      if (error.code === "PT409" || error.message === "revision_conflict") {
        const current = await loadContent(admin);
        throw new ApiError(409, "revision_conflict", "O conteúdo foi alterado noutro sítio.", {
          currentRevision: current.revision,
        });
      }
      if (error.code === "PT404" || error.message === "version_not_found") {
        throw new ApiError(404, "not_found", "Versão não encontrada.");
      }
      console.error("[api] falha ao restaurar versão:", error.message);
      throw new ApiError(503, "storage_unavailable", "Não foi possível restaurar.");
    }
    const row = (Array.isArray(data) ? data[0] : data) as { revision: number; updated_at: string } | undefined;
    if (!row) throw new ApiError(503, "storage_unavailable", "Não foi possível restaurar.");
    return json(200, { revision: row.revision, updatedAt: row.updated_at, content: parsed.data } satisfies ContentEnvelope);
  });

  /* -------------------------------- uploads -------------------------------- */

  const upload = safely(async (req) => {
    assertMethod(req, ["POST"]);
    assertSameOrigin(req);
    await requireAdmin(req);

    const bytes = await readBody(req, MAX_UPLOAD_BYTES);
    if (bytes.byteLength === 0) throw new ApiError(400, "empty_file", "O ficheiro está vazio.");

    const type = detectMediaType(bytes);
    if (!type) {
      throw new ApiError(415, "unsupported_media_type", "Formato não suportado. Usa JPG, PNG, WebP, GIF ou PDF.");
    }

    // O nome do ficheiro do cliente é ignorado: o caminho é gerado pelo servidor.
    const year = now().getUTCFullYear();
    const path = `uploads/${year}/${randomUUID()}.${extensionFor(type)}`;

    const { error } = await admin.storage.from(MEDIA_BUCKET).upload(path, bytes, {
      contentType: type,
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) {
      console.error("[api] falha no upload:", error.message);
      throw new ApiError(503, "storage_unavailable", "Não foi possível guardar o ficheiro.");
    }

    const { data } = admin.storage.from(MEDIA_BUCKET).getPublicUrl(path);
    return json(201, { url: data.publicUrl, contentType: type, size: bytes.byteLength });
  });

  return { login, logout, session, publicContent, adminContent, adminHistory, upload };
};

export type Api = ReturnType<typeof createApi>;
