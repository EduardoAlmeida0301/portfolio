/**
 * Utilitários HTTP da API, baseados nos tipos web standard (Request/Response)
 * para serem fáceis de testar sem servidor.
 */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly extra: Record<string, unknown> = {},
    public readonly headers: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const BASE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

export const json = (
  status: number,
  body: unknown,
  headers: Record<string, string | string[]> = {},
): Response => {
  const responseHeaders = new Headers({ ...BASE_HEADERS, "Content-Type": "application/json; charset=utf-8" });
  for (const [name, value] of Object.entries(headers)) {
    if (Array.isArray(value)) value.forEach((v) => responseHeaders.append(name, v));
    else responseHeaders.set(name, value);
  }
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: responseHeaders });
};

/** Converte qualquer erro numa resposta segura (sem expor detalhes internos). */
export const errorResponse = (error: unknown): Response => {
  if (error instanceof ApiError) {
    return json(error.status, { error: { code: error.code, message: error.message, ...error.extra } }, error.headers);
  }
  // Nunca devolver mensagens internas ao cliente.
  console.error("[api] erro inesperado:", error instanceof Error ? error.message : String(error));
  return json(500, { error: { code: "internal_error", message: "Ocorreu um erro inesperado. Tenta novamente." } });
};

/** Envolve um handler para garantir que nada rebenta sem resposta controlada. */
export const safely =
  (handler: (req: Request) => Promise<Response>) =>
  async (req: Request): Promise<Response> => {
    try {
      return await handler(req);
    } catch (error) {
      return errorResponse(error);
    }
  };

export const assertMethod = (req: Request, allowed: string[]): void => {
  if (!allowed.includes(req.method)) {
    throw new ApiError(405, "method_not_allowed", "Método não permitido.", {}, { Allow: allowed.join(", ") });
  }
};

/* -------------------------------------------------------------------------- */
/* Cookies                                                                    */
/* -------------------------------------------------------------------------- */

export const parseCookies = (header: string | null): Record<string, string> => {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name || name in cookies) continue;
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      /* ignora cookies malformados */
    }
  }
  return cookies;
};

export interface CookieOptions {
  maxAgeSeconds: number;
  secure: boolean;
}

export const serializeCookie = (name: string, value: string, options: CookieOptions): string => {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`,
  ];
  if (options.secure) parts.push("Secure");
  return parts.join("; ");
};

/* -------------------------------------------------------------------------- */
/* Origem / CSRF                                                              */
/* -------------------------------------------------------------------------- */

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Defesa contra CSRF para pedidos que alteram estado.
 * Camadas: cookie SameSite=Strict + validação de Origin + Sec-Fetch-Site.
 */
export const assertSameOrigin = (req: Request): void => {
  if (SAFE_METHODS.has(req.method)) return;

  const expected = new URL(req.url).origin;
  const origin = req.headers.get("origin");
  if (origin !== null && origin !== expected) {
    throw new ApiError(403, "forbidden_origin", "Origem não permitida.");
  }

  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new ApiError(403, "forbidden_origin", "Origem não permitida.");
  }
};

export const isSecureRequest = (req: Request): boolean => new URL(req.url).protocol === "https:";

export const clientIp = (req: Request): string => {
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return "unknown";
};

/* -------------------------------------------------------------------------- */
/* Corpo do pedido                                                            */
/* -------------------------------------------------------------------------- */

/** Lê o corpo respeitando um limite de bytes, mesmo sem Content-Length. */
export const readBody = async (req: Request, maxBytes: number): Promise<Uint8Array> => {
  const declared = req.headers.get("content-length");
  if (declared !== null) {
    const length = Number(declared);
    if (!Number.isFinite(length) || length < 0) {
      throw new ApiError(400, "bad_request", "Content-Length inválido.");
    }
    if (length > maxBytes) throw new ApiError(413, "payload_too_large", "O pedido é demasiado grande.");
  }

  if (!req.body) return new Uint8Array();

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new ApiError(413, "payload_too_large", "O pedido é demasiado grande.");
    }
    chunks.push(value);
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
};

/** Lê e valida JSON (Content-Type obrigatório, limite de tamanho, JSON válido). */
export const readJson = async (req: Request, maxBytes: number): Promise<unknown> => {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    throw new ApiError(415, "unsupported_media_type", "O pedido tem de ser application/json.");
  }
  const bytes = await readBody(req, maxBytes);
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new ApiError(400, "invalid_json", "O corpo do pedido não é JSON válido.");
  }
};
