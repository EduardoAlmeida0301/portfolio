import { SignJWT, jwtVerify } from "jose";

export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 horas
const ISSUER = "portfolio-admin";
const AUDIENCE = "portfolio-admin-api";

/** Em HTTPS usa o prefixo __Host-, que o browser só aceita com Secure + Path=/ e sem Domain. */
export const sessionCookieName = (secure: boolean): string =>
  secure ? "__Host-portfolio_admin" : "portfolio_admin";

export interface SessionClaims {
  email: string;
  /** Versão de sessão: ao subir na BD, todas as sessões antigas deixam de valer. */
  version: number;
}

const keyFrom = (secret: string): Uint8Array => new TextEncoder().encode(secret);

export const createSessionToken = async (
  claims: SessionClaims,
  secret: string,
  now: Date = new Date(),
): Promise<string> => {
  const issuedAt = Math.floor(now.getTime() / 1000);
  return new SignJWT({ sv: claims.version })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(claims.email.toLowerCase())
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + SESSION_TTL_SECONDS)
    .sign(keyFrom(secret));
};

/** Devolve as claims se o token for válido; caso contrário `null` (nunca lança). */
export const verifySessionToken = async (
  token: string,
  secret: string,
  now: Date = new Date(),
): Promise<SessionClaims | null> => {
  try {
    const { payload } = await jwtVerify(token, keyFrom(secret), {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
      currentDate: now,
    });
    if (typeof payload.sub !== "string" || typeof payload.sv !== "number") return null;
    return { email: payload.sub, version: payload.sv };
  } catch {
    return null;
  }
};
