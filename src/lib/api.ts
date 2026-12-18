import type { ContentEnvelope } from "@shared/content";

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  json?: unknown;
  body?: BodyInit;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

/** Cliente da API: mesma origem, cookies HttpOnly (nunca guardamos tokens em JS). */
export const apiRequest = async <T>(path: string, options: RequestOptions = {}): Promise<T> => {
  const headers: Record<string, string> = { Accept: "application/json", ...options.headers };
  let body = options.body;
  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      headers,
      body,
      credentials: "same-origin",
      cache: "no-cache", // reconfirma sempre com o servidor (a CDN trata do resto)
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiRequestError(0, "network_error", "Sem ligação ao servidor. Verifica a tua internet.");
  }

  if (response.status === 204) return undefined as T;

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    /* corpo vazio ou não-JSON */
  }

  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    const { code, message, ...details } = (error ?? {}) as Record<string, unknown>;
    throw new ApiRequestError(
      response.status,
      typeof code === "string" ? code : "request_failed",
      typeof message === "string" ? message : "O pedido falhou.",
      details,
    );
  }
  return payload as T;
};

export const fetchPublicContent = (signal?: AbortSignal) => apiRequest<ContentEnvelope>("/api/content", { signal });
