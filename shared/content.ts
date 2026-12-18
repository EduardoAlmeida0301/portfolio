/**
 * Modelo de conteúdo do portfolio.
 *
 * Esta é a ÚNICA fonte de verdade sobre o que pode ser editado no site.
 * É partilhada pelo frontend (formulários + render), pela API (validação
 * antes de gravar) e pelos testes.
 */
import { z } from "zod";

/* -------------------------------------------------------------------------- */
/* Primitivas seguras                                                         */
/* -------------------------------------------------------------------------- */

const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => z.string().trim().min(1, "Campo obrigatório").max(max);

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** Caminho relativo ao próprio site (ex.: /projects/foto.png). Sem "//" nem "..". */
const isSafeRelativePath = (value: string): boolean =>
  value.startsWith("/") &&
  !value.startsWith("//") &&
  !value.includes("\\") &&
  !/[<>"]/.test(value) &&
  !CONTROL_CHARS.test(value) &&
  !value.split("/").includes("..");

const isHttpUrl = (value: string, protocols: string[]): boolean => {
  if (CONTROL_CHARS.test(value)) return false;
  try {
    const url = new URL(value);
    return protocols.includes(url.protocol) && url.hostname.length > 0;
  } catch {
    return false;
  }
};

/** Ligações: https, http, mailto, tel, caminho relativo ou âncora (#). */
export const isSafeLink = (value: string): boolean => {
  if (value.length === 0 || value.length > 2000) return false;
  if (value.startsWith("#")) return /^#[A-Za-z0-9_-]+$/.test(value);
  if (value.startsWith("/")) return isSafeRelativePath(value);
  if (value.startsWith("mailto:")) {
    return /^mailto:[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(value) && !CONTROL_CHARS.test(value);
  }
  if (value.startsWith("tel:")) return /^tel:\+?[0-9 ()-]{3,30}$/.test(value);
  return isHttpUrl(value, ["https:", "http:"]);
};

/** http só é aceite para a máquina local (Supabase local em desenvolvimento). */
const isLocalHttp = (value: string): boolean => {
  if (!isHttpUrl(value, ["http:"])) return false;
  const { hostname } = new URL(value);
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
};

/** Imagens/ficheiros: caminho relativo ou https. Nunca data:, javascript:, etc. */
export const isSafeAsset = (value: string): boolean => {
  if (value.length === 0 || value.length > 2000) return false;
  if (value.startsWith("/")) return isSafeRelativePath(value);
  return isHttpUrl(value, ["https:"]) || isLocalHttp(value);
};

const link = z.string().trim().refine(isSafeLink, {
  message: "Ligação inválida. Usa https://, mailto:, tel:, um caminho como /ficheiro.pdf ou uma âncora #secção.",
});

const webLink = z
  .string()
  .trim()
  .refine((value) => isHttpUrl(value, ["https:", "http:"]), {
    message: "Usa um endereço completo que comece por https://",
  });

const asset = z.string().trim().refine(isSafeAsset, {
  message: "Imagem inválida. Usa um caminho como /imagem.png ou um endereço https://.",
});

/** Campo opcional: string vazia é tratada como "não definido". */
const optional = <T extends z.ZodTypeAny>(schema: T) =>
  z.union([z.literal("").transform(() => undefined), schema]).optional();

/** Letras, números e hífenes (aceita também maiúsculas, para não partir links antigos). */
export const SLUG_PATTERN = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

const slug = z
  .string()
  .trim()
  .min(1, "Campo obrigatório")
  .max(80)
  .regex(SLUG_PATTERN, "Usa só letras, números e hífenes, sem espaços (ex.: o-meu-projeto)");

/* -------------------------------------------------------------------------- */
/* Secções                                                                    */
/* -------------------------------------------------------------------------- */

export const NAV_TARGETS = ["about", "journey", "projects", "contact"] as const;
export const TIMELINE_TYPES = ["work", "education", "achievement", "activity"] as const;
export const SOCIAL_PLATFORMS = ["github", "linkedin", "email", "cv"] as const;

export type NavTarget = (typeof NAV_TARGETS)[number];
export type TimelineType = (typeof TIMELINE_TYPES)[number];
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

const sectionHeading = z.object({
  eyebrow: required(40),
  title: required(60),
  highlight: required(60),
});

const skillGroup = z.object({
  title: required(60),
  description: required(200),
  items: z.array(required(60)).max(60),
});

const timelinePopup = z.object({
  startDate: optional(text(40)),
  endDate: optional(text(40)),
  location: optional(text(120)),
  summary: optional(text(2000)),
  hardSkills: z.array(required(60)).max(30).optional(),
  softSkills: z.array(required(60)).max(30).optional(),
  highlights: z.array(required(300)).max(20).optional(),
  image: optional(asset),
});

const timelineItem = z.object({
  id: slug,
  year: required(20),
  title: required(120),
  company: required(120),
  description: required(500),
  type: z.enum(TIMELINE_TYPES),
  hidden: z.boolean().optional(),
  popup: timelinePopup.optional(),
});

const project = z.object({
  id: slug,
  title: required(120),
  shortDescription: required(400),
  fullDescription: required(6000),
  tags: z.array(required(40)).max(20),
  image: asset,
  gallery: z.array(asset).max(30),
  features: z.array(required(300)).max(20),
  githubUrl: optional(webLink),
  liveUrl: optional(webLink),
  userManualUrl: optional(link),
  hidden: z.boolean().optional(),
});

const socialLink = z.object({
  platform: z.enum(SOCIAL_PLATFORMS),
  url: link,
  label: required(30),
  handle: optional(text(80)),
});

/* -------------------------------------------------------------------------- */
/* Documento completo                                                         */
/* -------------------------------------------------------------------------- */

export const siteContentSchema = z
  .object({
    schemaVersion: z.literal(1),

    meta: z.object({
      title: required(120),
      description: required(300),
      author: required(100),
    }),

    branding: z.object({
      initials: required(6),
    }),

    hero: z.object({
      greeting: required(60),
      name: required(80),
      role: required(120),
      tagline: required(400),
    }),

    navigation: z
      .array(z.object({ label: required(30), target: z.enum(NAV_TARGETS) }))
      .min(1)
      .max(8),

    sections: z.object({
      about: sectionHeading,
      journey: sectionHeading,
      projects: sectionHeading,
      contact: sectionHeading.extend({ text: required(400) }),
    }),

    about: z.object({
      photo: z.object({ src: asset, alt: required(160) }),
      story: z.object({
        title: required(60),
        paragraphs: z.array(required(1500)).min(1).max(12),
      }),
      hardSkills: skillGroup,
      softSkills: skillGroup,
      quickFacts: z.array(z.object({ value: required(20), label: required(40) })).max(4),
    }),

    timeline: z.array(timelineItem).max(40),

    projects: z.array(project).max(40),

    contact: z.object({
      links: z.array(socialLink).max(4),
    }),

    footer: z.object({
      /** Aceita o marcador {year}, substituído pelo ano atual. */
      text: required(200),
    }),

    ui: z.object({
      getInTouch: required(40),
      scroll: required(30),
      backToProjects: required(60),
      aboutProject: required(60),
      keyFeatures: required(60),
      technologies: required(60),
      viewManual: required(60),
      liveDemo: required(60),
      viewRepository: required(60),
      projectNotFound: required(80),
      timelineHardSkills: required(40),
      timelineSoftSkills: required(40),
      timelineHighlights: required(40),
      typeWork: required(40),
      typeEducation: required(40),
      typeAchievement: required(40),
      typeActivity: required(40),
    }),
  })
  .superRefine((content, ctx) => {
    /** Marca cada repetição (a partir da segunda ocorrência) de um valor. */
    const flagRepeats = (values: string[], path: (index: number) => (string | number)[], message: string) => {
      values.forEach((value, index) => {
        if (values.indexOf(value) !== index) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: path(index), message });
        }
      });
    };

    flagRepeats(
      content.projects.map((p) => p.id),
      (i) => ["projects", i, "id"],
      "Já existe outro projeto com este identificador",
    );
    flagRepeats(
      content.timeline.map((t) => t.id),
      (i) => ["timeline", i, "id"],
      "Já existe outro item com este identificador",
    );
    flagRepeats(
      content.contact.links.map((l) => l.platform),
      (i) => ["contact", "links", i, "platform"],
      "Cada rede só pode aparecer uma vez",
    );
  });

export type SiteContent = z.infer<typeof siteContentSchema>;
export type Project = SiteContent["projects"][number];
export type TimelineItem = SiteContent["timeline"][number];
export type SocialLink = SiteContent["contact"]["links"][number];

/** Tamanho máximo (bytes) do documento serializado aceite pela API. */
export const MAX_CONTENT_BYTES = 256 * 1024;

/** Resposta da API: o conteúdo e a sua versão. `revision = 0` => ainda nunca guardado. */
export interface ContentEnvelope {
  revision: number;
  updatedAt: string | null;
  content: SiteContent;
}

/** Prefixo das chaves que são só notas (ex.: no modelo de importação). */
export const COMMENT_KEY_PREFIX = "_comentario";

/**
 * Remove, em todos os níveis, as chaves que começam por "_comentario".
 * Permite que um ficheiro de importação traga explicações junto de cada campo.
 */
export const stripComments = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(stripComments);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !key.startsWith(COMMENT_KEY_PREFIX))
        .map(([key, item]) => [key, stripComments(item)]),
    );
  }
  return value;
};

/** Formata o texto do rodapé (substitui {year}). */
export const formatFooter = (text: string, year: number = new Date().getFullYear()): string =>
  text.split("{year}").join(String(year));

/**
 * Remove campos opcionais vazios e normaliza antes de guardar, para o JSON
 * ficar limpo e sem `undefined` nem strings vazias soltas.
 */
export const normalizeContent = (content: SiteContent): SiteContent => {
  const parsed = siteContentSchema.parse(content);
  return JSON.parse(JSON.stringify(parsed)) as SiteContent;
};
