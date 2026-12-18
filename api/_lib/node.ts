/**
 * Adaptador entre o Node (IncomingMessage/ServerResponse, usado pela Vercel e
 * pelo servidor de desenvolvimento) e a API baseada em Request/Response.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { ApiError, errorResponse } from "./http.js";

type MaybeParsedRequest = IncomingMessage & { body?: unknown };
export type WebHandler = (req: Request) => Promise<Response>;

/** Limite duro do corpo aceite pelo adaptador (cada endpoint aplica o seu, mais apertado). */
const ADAPTER_MAX_BODY_BYTES = 5 * 1024 * 1024;

const firstValue = (value: string | string[] | undefined): string | undefined =>
  (Array.isArray(value) ? value[0] : value)?.split(",")[0]?.trim() || undefined;

const originOf = (req: IncomingMessage): string => {
  const encrypted = Boolean((req.socket as { encrypted?: boolean }).encrypted);
  const proto = firstValue(req.headers["x-forwarded-proto"]) ?? (encrypted ? "https" : "http");
  const host = firstValue(req.headers["x-forwarded-host"]) ?? req.headers.host ?? "localhost";
  return `${proto}://${host}`;
};

const collectBody = async (req: MaybeParsedRequest): Promise<Uint8Array | undefined> => {
  // A Vercel pode já ter lido e interpretado o corpo.
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) return new Uint8Array(req.body);
    if (typeof req.body === "string") return new TextEncoder().encode(req.body);
    return new TextEncoder().encode(JSON.stringify(req.body));
  }

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);
    total += buffer.byteLength;
    if (total > ADAPTER_MAX_BODY_BYTES) throw new ApiError(413, "payload_too_large", "O pedido é demasiado grande.");
    chunks.push(buffer);
  }
  return chunks.length > 0 ? new Uint8Array(Buffer.concat(chunks)) : undefined;
};

export const toNodeHandler =
  (handler: WebHandler) =>
  async (req: MaybeParsedRequest, res: ServerResponse): Promise<void> => {
    let response: Response;
    try {
      const url = new URL(req.url ?? "/", originOf(req));
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) value.forEach((v) => headers.append(name, v));
        else headers.set(name, value);
      }

      const method = (req.method ?? "GET").toUpperCase();
      const hasBody = method !== "GET" && method !== "HEAD";
      const body = hasBody ? await collectBody(req) : undefined;
      // O corpo já foi lido por inteiro: o tamanho real substitui o declarado.
      if (body) headers.set("content-length", String(body.byteLength));

      response = await handler(new Request(url, { method, headers, body: body ?? null }));
    } catch (error) {
      response = errorResponse(error);
    }

    res.statusCode = response.status;
    response.headers.forEach((value, name) => {
      if (name.toLowerCase() !== "set-cookie") res.setHeader(name, value);
    });
    const cookies = response.headers.getSetCookie();
    if (cookies.length > 0) res.setHeader("Set-Cookie", cookies);

    if (response.body === null) {
      res.end();
      return;
    }
    res.end(Buffer.from(await response.arrayBuffer()));
  };
