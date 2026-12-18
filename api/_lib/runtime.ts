import { createApi, createDeps, type Api } from "./app.js";
import { ConfigError, parseEnv } from "./env.js";
import { json } from "./http.js";
import type { WebHandler } from "./node.js";

let cached: Api | undefined;

const getApi = (): Api => {
  cached ??= createApi(createDeps(parseEnv(process.env)));
  return cached;
};

/**
 * Liga um endpoint à API real (variáveis de ambiente). Se a configuração
 * estiver incompleta responde 503 sem revelar nomes de variáveis ao público.
 */
export const route =
  (select: (api: Api) => WebHandler): WebHandler =>
  async (req) => {
    let api: Api;
    try {
      api = getApi();
    } catch (error) {
      if (error instanceof ConfigError) {
        console.error(`[api] ${error.message}`);
        return json(503, { error: { code: "server_misconfigured", message: "O servidor não está configurado." } });
      }
      throw error;
    }
    return select(api)(req);
  };
