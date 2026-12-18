import { describe, expect, it } from "vitest";
import { defaultContent } from "./defaultContent.ts";
import {
  MAX_CONTENT_BYTES,
  formatFooter,
  isSafeAsset,
  isSafeLink,
  normalizeContent,
  siteContentSchema,
  type SiteContent,
} from "./content.ts";
import { slugify, uniqueSlug } from "./slug.ts";

const clone = (): SiteContent => structuredClone(defaultContent);

describe("conteúdo por omissão", () => {
  it("é válido e cabe no limite", () => {
    expect(siteContentSchema.safeParse(defaultContent).success).toBe(true);
    expect(JSON.stringify(defaultContent).length).toBeLessThan(MAX_CONTENT_BYTES);
  });

  it("tem exemplos neutros, sem dados pessoais", () => {
    expect(defaultContent.projects.length).toBeGreaterThan(0);
    expect(defaultContent.projects.some((p) => p.id !== p.id.toLowerCase())).toBe(true);
    expect(defaultContent.timeline.length).toBeGreaterThan(0);
    expect(defaultContent.contact.links.map((l) => l.platform)).toEqual(["github", "linkedin", "email", "cv"]);
  });

  it("não tem identificadores repetidos", () => {
    const ids = defaultContent.timeline.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("ligações seguras", () => {
  it.each([
    "https://github.com/user",
    "http://example.com/a?b=c",
    "mailto:person@example.com",
    "tel:+351 912 345 678",
    "/cv.pdf",
    "/Project 1/User Manual.pdf",
    "#about",
  ])("aceita %s", (value) => expect(isSafeLink(value)).toBe(true));

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "data:text/html;base64,AAAA",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "//evil.example/x",
    "/../secret",
    "/a/../b",
    "\\\\server\\share",
    "https://",
    "ftp://example.com",
    "mailto:",
    "mailto:a b@c.com",
    "#a b",
    "",
    "https://example.com/\u0000",
    `https://example.com/${"a".repeat(2000)}`,
  ])("rejeita %j", (value) => expect(isSafeLink(value)).toBe(false));
});

describe("imagens seguras", () => {
  it.each([
    "/profile.jpg",
    "/My Project/My Project - 1.jpeg",
    "https://abc.supabase.co/storage/v1/object/public/site-media/x.png",
    "http://127.0.0.1:54321/storage/v1/object/public/site-media/x.png",
    "http://localhost:54321/x.png",
  ])("aceita %s", (value) => expect(isSafeAsset(value)).toBe(true));

  it.each([
    "data:image/png;base64,AAAA",
    "javascript:alert(1)",
    "http://evil.example/x.png",
    "http://127.0.0.1.evil.example/x.png",
    "//evil.example/x.png",
    "/x.png\"onerror=\"alert(1)",
    "/<script>.png",
    "",
    "relativo/sem-barra.png",
  ])("rejeita %j", (value) => expect(isSafeAsset(value)).toBe(false));
});

describe("validação do documento", () => {
  it("rejeita campos obrigatórios vazios ou só com espaços", () => {
    const content = clone();
    content.hero.name = "   ";
    const result = siteContentSchema.safeParse(content);
    expect(result.success).toBe(false);
  });

  it("aparam espaços nas extremidades", () => {
    const content = clone();
    content.hero.name = "  Ana  ";
    const parsed = siteContentSchema.parse(content);
    expect(parsed.hero.name).toBe("Ana");
  });

  it("trata strings vazias opcionais como ausentes", () => {
    const content = clone();
    content.projects[0]!.liveUrl = "";
    content.projects[0]!.githubUrl = "";
    const parsed = normalizeContent(content);
    expect(parsed.projects[0]).not.toHaveProperty("liveUrl");
    expect(parsed.projects[0]).not.toHaveProperty("githubUrl");
  });

  it("limita tamanhos e quantidades", () => {
    const tooManyFacts = clone();
    tooManyFacts.about.quickFacts = Array.from({ length: 5 }, (_, i) => ({ value: String(i), label: "x" }));
    expect(siteContentSchema.safeParse(tooManyFacts).success).toBe(false);

    const noParagraphs = clone();
    noParagraphs.about.story.paragraphs = [];
    expect(siteContentSchema.safeParse(noParagraphs).success).toBe(false);

    const noNav = clone();
    noNav.navigation = [];
    expect(siteContentSchema.safeParse(noNav).success).toBe(false);
  });

  it("aponta o caminho exato do erro", () => {
    const content = clone();
    content.projects[2]!.tags = [""];
    const result = siteContentSchema.safeParse(content);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]!.path.join(".")).toBe("projects.2.tags.0");
  });

  it("remove chaves desconhecidas", () => {
    const parsed = siteContentSchema.parse({ ...clone(), extra: 1 });
    expect(parsed).not.toHaveProperty("extra");
  });

  it("rejeita lixo que não é objeto", () => {
    for (const bad of [null, undefined, 1, "x", [], { schemaVersion: 2 }]) {
      expect(siteContentSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("utilitários", () => {
  it("formatFooter substitui {year}", () => {
    expect(formatFooter("© {year} Ana", 2030)).toBe("© 2030 Ana");
    expect(formatFooter("© {year} e {year}", 2030)).toBe("© 2030 e 2030");
  });

  it("slugify remove acentos e símbolos", () => {
    expect(slugify("Olá, Mundo! 2026")).toBe("ola-mundo-2026");
    expect(slugify("  --Já--  ")).toBe("ja");
    expect(slugify("???")).toBe("");
  });

  it("uniqueSlug evita colisões", () => {
    expect(uniqueSlug("Meu Projeto", [])).toBe("meu-projeto");
    expect(uniqueSlug("Meu Projeto", ["meu-projeto"])).toBe("meu-projeto-2");
    expect(uniqueSlug("Meu Projeto", ["meu-projeto", "meu-projeto-2"])).toBe("meu-projeto-3");
    expect(uniqueSlug("???", [])).toBe("item");
  });
});
