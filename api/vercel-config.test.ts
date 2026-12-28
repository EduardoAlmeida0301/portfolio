import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Garante que a configuração que vai para a Vercel mantém todas as proteções. */
const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
  crons: { path: string; schedule: string }[];
  rewrites: { source: string; destination: string }[];
  headers: { source: string; headers: { key: string; value: string }[] }[];
};

const headersFor = (source: string) =>
  Object.fromEntries(config.headers.find((entry) => entry.source === source)!.headers.map((h) => [h.key, h.value]));

describe("vercel.json", () => {
  const all = headersFor("/(.*)");

  it("aplica a todas as rotas os cabeçalhos de proteção", () => {
    expect(all["X-Content-Type-Options"]).toBe("nosniff");
    expect(all["X-Frame-Options"]).toBe("DENY");
    expect(all["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(all["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(all["Permissions-Policy"]).toMatch(/camera=\(\).*microphone=\(\).*geolocation=\(\)/);
    expect(all["Strict-Transport-Security"]).toMatch(/max-age=(\d+)/);
    expect(Number(/max-age=(\d+)/.exec(all["Strict-Transport-Security"]!)![1])).toBeGreaterThanOrEqual(31536000);
  });

  it("tem uma CSP restritiva (sem scripts inline/eval, sem plugins, sem frames)", () => {
    const csp = all["Content-Security-Policy"]!;
    const directive = (name: string) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? "";
    expect(directive("default-src")).toBe("default-src 'self'");
    expect(directive("script-src")).toBe("script-src 'self'");
    expect(directive("connect-src")).toBe("connect-src 'self'"); // o browser só fala com o próprio site
    expect(directive("object-src")).toBe("object-src 'none'");
    expect(directive("base-uri")).toBe("base-uri 'self'");
    expect(directive("form-action")).toBe("form-action 'self'");
    expect(directive("frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toMatch(/unsafe-eval|script-src[^;]*unsafe-inline|\*/);
    // imagens: só do próprio site, data/blob e qualquer https (nunca http); o resto fica fechado
    expect(directive("img-src")).toBe("img-src 'self' data: blob: https:");
    expect(directive("font-src")).toBe("font-src 'self' data:");
  });

  it("os ficheiros com hash ficam em cache para sempre; a página e a API nunca", () => {
    expect(headersFor("/assets/(.*)")["Cache-Control"]).toBe("public, max-age=31536000, immutable");
    expect(headersFor("/demo/(.*)")["Cache-Control"]).toMatch(/max-age=\d+/);
    // a página (index.html) e a API não têm regra de cache longa
    expect(all["Cache-Control"]).toBeUndefined();
  });

  it("a área de administração não é indexada", () => {
    expect(headersFor("/admin(.*)")["X-Robots-Tag"]).toMatch(/noindex/);
  });

  it("consulta a base de dados uma vez por dia, para o Supabase gratuito não a pausar", () => {
    // o plano Hobby da Vercel só aceita crons diários: minuto e hora fixos
    expect(config.crons).toEqual([{ path: "/api/content", schedule: expect.stringMatching(/^\d+ \d+ \* \* \*$/) }]);
  });

  it("as rotas /api nunca caem na aplicação (SPA)", () => {
    const rewrite = config.rewrites.find((r) => r.destination === "/index.html")!;
    expect(rewrite.source).toBe("/((?!api/).*)");
    expect(new RegExp(`^${rewrite.source}$`).test("/api/content")).toBe(false);
    expect(new RegExp(`^${rewrite.source}$`).test("/project/x")).toBe(true);
  });
});
