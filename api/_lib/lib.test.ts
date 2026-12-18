import { describe, expect, it } from "vitest";
import { ApiError, assertSameOrigin, clientIp, errorResponse, parseCookies, readBody, readJson, serializeCookie } from "./http.ts";
import { parseEnv, ConfigError } from "./env.ts";
import { detectMediaType } from "./media.ts";
import { SESSION_TTL_SECONDS, createSessionToken, sessionCookieName, verifySessionToken } from "./session.ts";
import { SignJWT } from "jose";

const SECRET = "x".repeat(48);
const req = (init: RequestInit & { url?: string } = {}) => new Request(init.url ?? "http://localhost:5173/api/x", init);

describe("sessões (JWT)", () => {
  it("cria e valida um token", async () => {
    const token = await createSessionToken({ email: "A@B.com", version: 3 }, SECRET);
    expect(await verifySessionToken(token, SECRET)).toEqual({ email: "a@b.com", version: 3 });
  });

  it("rejeita segredo errado, token adulterado e lixo", async () => {
    const token = await createSessionToken({ email: "a@b.com", version: 1 }, SECRET);
    expect(await verifySessionToken(token, "y".repeat(48))).toBeNull();
    expect(await verifySessionToken(`${token.slice(0, -2)}xx`, SECRET)).toBeNull();
    expect(await verifySessionToken("", SECRET)).toBeNull();
    expect(await verifySessionToken("a.b.c", SECRET)).toBeNull();
  });

  it("expira ao fim do TTL", async () => {
    const issued = new Date("2030-01-01T00:00:00Z");
    const token = await createSessionToken({ email: "a@b.com", version: 1 }, SECRET, issued);
    const justBefore = new Date(issued.getTime() + (SESSION_TTL_SECONDS - 5) * 1000);
    const justAfter = new Date(issued.getTime() + (SESSION_TTL_SECONDS + 5) * 1000);
    expect(await verifySessionToken(token, SECRET, justBefore)).not.toBeNull();
    expect(await verifySessionToken(token, SECRET, justAfter)).toBeNull();
  });

  it("rejeita o ataque alg=none e outros algoritmos", async () => {
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({ sub: "a@b.com", sv: 1, iss: "portfolio-admin", aud: "portfolio-admin-api", exp: 9999999999 }),
    ).toString("base64url");
    expect(await verifySessionToken(`${header}.${payload}.`, SECRET)).toBeNull();

    const hs512 = await new SignJWT({ sv: 1 })
      .setProtectedHeader({ alg: "HS512" })
      .setSubject("a@b.com")
      .setIssuer("portfolio-admin")
      .setAudience("portfolio-admin-api")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(SECRET));
    expect(await verifySessionToken(hs512, SECRET)).toBeNull();
  });

  it("rejeita tokens de outro emissor/audiência ou sem versão", async () => {
    const key = new TextEncoder().encode(SECRET);
    const wrongAudience = await new SignJWT({ sv: 1 })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("a@b.com")
      .setIssuer("portfolio-admin")
      .setAudience("outra-app")
      .setExpirationTime("1h")
      .sign(key);
    const noVersion = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("a@b.com")
      .setIssuer("portfolio-admin")
      .setAudience("portfolio-admin-api")
      .setExpirationTime("1h")
      .sign(key);
    expect(await verifySessionToken(wrongAudience, SECRET)).toBeNull();
    expect(await verifySessionToken(noVersion, SECRET)).toBeNull();
  });

  it("o nome do cookie depende de HTTPS", () => {
    expect(sessionCookieName(true)).toBe("__Host-portfolio_admin");
    expect(sessionCookieName(false)).toBe("portfolio_admin");
  });
});

describe("cookies", () => {
  it("serializa com atributos de segurança", () => {
    const cookie = serializeCookie("n", "a b;c", { maxAgeSeconds: 60, secure: true });
    expect(cookie).toBe("n=a%20b%3Bc; Path=/; HttpOnly; SameSite=Strict; Max-Age=60; Secure");
    expect(serializeCookie("n", "v", { maxAgeSeconds: 0, secure: false })).not.toContain("Secure");
  });

  it("faz parse tolerante e ignora duplicados e malformados", () => {
    expect(parseCookies("a=1; b=2; a=3; =x; c=%E0%A4%A; d=ok")).toEqual({ a: "1", b: "2", d: "ok" });
    expect(parseCookies(null)).toEqual({});
  });
});

describe("origem / CSRF", () => {
  const post = (headers: Record<string, string>) => req({ method: "POST", headers });

  it("aceita pedidos do mesmo site e sem cabeçalhos de browser", () => {
    expect(() => assertSameOrigin(post({ origin: "http://localhost:5173" }))).not.toThrow();
    expect(() => assertSameOrigin(post({ "sec-fetch-site": "same-origin" }))).not.toThrow();
    expect(() => assertSameOrigin(post({}))).not.toThrow();
  });

  it("recusa origens externas, subdomínios e portas diferentes", () => {
    for (const origin of ["https://evil.example", "http://localhost:5174", "http://localhost.evil.example", "null"]) {
      expect(() => assertSameOrigin(post({ origin }))).toThrow(ApiError);
    }
    expect(() => assertSameOrigin(post({ "sec-fetch-site": "cross-site" }))).toThrow(ApiError);
    expect(() => assertSameOrigin(post({ "sec-fetch-site": "same-site" }))).toThrow(ApiError);
  });

  it("não valida pedidos de leitura", () => {
    expect(() => assertSameOrigin(req({ method: "GET", headers: { origin: "https://evil.example" } }))).not.toThrow();
  });
});

describe("corpo do pedido", () => {
  it("respeita o limite com e sem Content-Length", async () => {
    const big = new Uint8Array(1000);
    await expect(readBody(req({ method: "POST", body: big, headers: { "content-length": "1000" } }), 500)).rejects.toMatchObject({ status: 413 });
    // Content-Length mentiroso: o limite aplica-se aos bytes realmente lidos.
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(400));
        controller.enqueue(new Uint8Array(400));
        controller.close();
      },
    });
    await expect(
      readBody(new Request("http://x/api", { method: "POST", body: stream, duplex: "half" } as RequestInit), 500),
    ).rejects.toMatchObject({ status: 413 });
    await expect(readBody(req({ method: "POST", headers: { "content-length": "abc" }, body: "x" }), 10)).rejects.toMatchObject({ status: 400 });
  });

  it("valida o JSON", async () => {
    const send = (body: string, type = "application/json") => req({ method: "POST", body, headers: { "content-type": type } });
    expect(await readJson(send('{"a":1}'), 100)).toEqual({ a: 1 });
    expect(await readJson(send('{"a":1}', "application/json; charset=utf-8"), 100)).toEqual({ a: 1 });
    await expect(readJson(send("{"), 100)).rejects.toMatchObject({ status: 400 });
    await expect(readJson(send("{}", "text/plain"), 100)).rejects.toMatchObject({ status: 415 });
    await expect(readJson(req({ method: "POST", body: "{}" , headers: { "content-type": "" } }), 100)).rejects.toMatchObject({ status: 415 });
  });
});

describe("erros", () => {
  it("não expõe detalhes internos", async () => {
    const response = errorResponse(new Error("password=segredo na query SQL"));
    const body = JSON.stringify(await response.json());
    expect(response.status).toBe(500);
    expect(body).not.toContain("segredo");
  });

  it("mantém o estado e código de ApiError", async () => {
    const response = errorResponse(new ApiError(418, "teste", "Chávena"));
    expect(response.status).toBe(418);
    expect((await response.json()).error.code).toBe("teste");
  });
});

describe("IP do cliente", () => {
  it("prefere x-real-ip e usa o primeiro de x-forwarded-for", () => {
    expect(clientIp(req({ headers: { "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" } }))).toBe("1.1.1.1");
    expect(clientIp(req({ headers: { "x-forwarded-for": "2.2.2.2, 3.3.3.3" } }))).toBe("2.2.2.2");
    expect(clientIp(req())).toBe("unknown");
  });
});

describe("ambiente", () => {
  const valid = {
    SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_ANON_KEY: "a".repeat(30),
    SUPABASE_SERVICE_ROLE_KEY: "b".repeat(30),
    SESSION_SECRET: "c".repeat(32),
    ADMIN_EMAIL: "admin@example.com",
  };

  it("aceita configuração completa", () => expect(parseEnv(valid).ADMIN_EMAIL).toBe("admin@example.com"));

  it("lista as variáveis em falta sem mostrar valores", () => {
    try {
      parseEnv({ ...valid, SESSION_SECRET: "curto", ADMIN_EMAIL: undefined });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      const message = (error as ConfigError).message;
      expect(message).toContain("SESSION_SECRET");
      expect(message).toContain("ADMIN_EMAIL");
      expect(message).not.toContain("curto");
    }
  });
});

describe("tipos de ficheiro", () => {
  const bytes = (...values: number[]) => Uint8Array.from(values);
  it("reconhece formatos permitidos", () => {
    expect(detectMediaType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(detectMediaType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(detectMediaType(new TextEncoder().encode("GIF89a...."))).toBe("image/gif");
    expect(detectMediaType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(detectMediaType(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
  });

  it("rejeita o resto", () => {
    for (const sample of ["<svg/>", "<?xml version", "<html>", "MZ", "", "RIFF\0\0\0\0WAVEfmt "]) {
      expect(detectMediaType(new TextEncoder().encode(sample))).toBeNull();
    }
    expect(detectMediaType(new Uint8Array())).toBeNull();
  });
});
