import { existsSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Variáveis lidas pela API (só do servidor; nunca chegam ao browser). */
const API_ENV_KEYS = [
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SESSION_SECRET",
  "ADMIN_EMAIL",
];

type Middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => void | Promise<void>;
type Loader = (file: string) => Promise<{ default: (req: unknown, res: unknown) => Promise<void> }>;

const notFound = (res: ServerResponse) => {
  res.statusCode = 404;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ error: { code: "not_found", message: "Rota inexistente." } }));
};

/**
 * Encaminha /api/* para o ficheiro correspondente, com o mesmo código que corre
 * na Vercel em produção (um ficheiro por rota: /api/auth/login -> api/auth/login.ts).
 */
const apiMiddleware = (load: Loader, onError: (error: unknown) => void): Middleware => async (req, res, next) => {
  const pathname = (req.url ?? "").split("?")[0] ?? "";
  if (!pathname.startsWith("/api/")) return next();

  // Só rotas simples; nunca ficheiros internos (_lib) nem travessia de pastas.
  if (!/^\/api\/[a-z0-9]+(?:\/[a-z0-9-]+)*$/.test(pathname)) return notFound(res);
  const file = path.resolve(process.cwd(), `.${pathname}.ts`);
  if (!existsSync(file)) return notFound(res);

  try {
    await (await load(file)).default(req, res);
  } catch (error) {
    onError(error);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: { code: "internal_error", message: "Erro interno." } }));
  }
};

const loadApiEnv = (mode: string) => {
  const fileEnv = loadEnv(mode, process.cwd(), "");
  for (const key of API_ENV_KEYS) {
    if (process.env[key] === undefined && fileEnv[key] !== undefined) process.env[key] = fileEnv[key];
  }
};

/**
 * Cabeçalhos de segurança de produção (vercel.json), aplicados também no
 * "vite preview" para os testes correrem com a mesma CSP que a Vercel.
 */
const securityHeaders = (mode: string): Record<string, string> => {
  loadApiEnv(mode);
  const config = JSON.parse(readFileSync(path.resolve(process.cwd(), "vercel.json"), "utf8")) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  const headers: Record<string, string> = {};
  for (const { key, value } of config.headers.find((rule) => rule.source === "/(.*)")?.headers ?? []) headers[key] = value;

  // Em testes com Supabase local (http), permite as imagens desse servidor.
  const supabase = process.env.SUPABASE_URL;
  if (supabase && supabase.startsWith("http://") && headers["Content-Security-Policy"]) {
    headers["Content-Security-Policy"] = headers["Content-Security-Policy"]
      .replace("img-src 'self'", `img-src 'self' ${new URL(supabase).origin}`)
      .replace("; upgrade-insecure-requests", "");
    delete headers["Strict-Transport-Security"];
  }
  return headers;
};

const portfolioApi = (mode: string): Plugin => ({
  name: "portfolio-api",
  configureServer(server) {
    loadApiEnv(mode);
    server.middlewares.use(
      apiMiddleware(
        (file) => server.ssrLoadModule(file) as ReturnType<Loader>,
        (error) => server.config.logger.error(String(error instanceof Error ? error.stack : error)),
      ),
    );
  },
  async configurePreviewServer(server) {
    loadApiEnv(mode);
    // O preview serve o build de produção; as funções correm via Vite em modo SSR.
    const { createServer } = await import("vite");
    const loader = await createServer({
      configFile: false,
      appType: "custom",
      server: { middlewareMode: true },
      optimizeDeps: { noDiscovery: true, include: [] },
      logLevel: "error",
    });
    server.httpServer?.once("close", () => void loader.close());
    server.middlewares.use(
      apiMiddleware(
        (file) => loader.ssrLoadModule(file) as ReturnType<Loader>,
        (error) => console.error(String(error instanceof Error ? error.stack : error)),
      ),
    );
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), portfolioApi(mode)],
  preview: { headers: securityHeaders(mode) },
  build: {
    sourcemap: false, // nunca publicar o código-fonte
    emptyOutDir: true, // cada build começa do zero: nada de ficheiros antigos no deploy
    chunkSizeWarningLimit: 400,
    rollupOptions: {
      output: {
        // Bibliotecas grandes em ficheiros próprios: descarregam em paralelo e ficam em cache entre versões do site.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          if (/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return "motion";
          if (/node_modules\/(react-router|react-router-dom|@remix-run)\//.test(id)) return "router";
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
          return undefined;
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@shared": path.resolve(__dirname, "./shared"),
    },
  },
}));
