import { z } from "zod";

const envSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  /** Segredo para assinar as sessões de admin (mín. 32 caracteres, aleatório). */
  SESSION_SECRET: z.string().min(32),
  /** Único email autorizado a administrar o site. */
  ADMIN_EMAIL: z.string().email(),
});

export type Env = z.infer<typeof envSchema>;

export class ConfigError extends Error {
  constructor(public readonly missing: string[]) {
    super(`Configuração em falta ou inválida: ${missing.join(", ")}`);
    this.name = "ConfigError";
  }
}

export const parseEnv = (source: Record<string, string | undefined>): Env => {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new ConfigError(names);
  }
  return result.data;
};
