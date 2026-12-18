import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { siteContentSchema, stripComments } from "./content";

const raw = readFileSync(new URL("../docs/modelo-importacao.json", import.meta.url), "utf8");
const template = JSON.parse(raw) as unknown;

describe("modelo de importação (docs/modelo-importacao.json)", () => {
  it("é importável tal como está: passa a validação depois de retirados os comentários", () => {
    const result = siteContentSchema.safeParse(stripComments(template));
    expect(result.success, result.success ? "" : JSON.stringify(result.error.issues.slice(0, 5))).toBe(true);
  });

  it("os comentários não deixam rasto no conteúdo importado", () => {
    expect(JSON.stringify(stripComments(template))).not.toContain("_comentario");
  });

  it("cada campo tem a sua explicação (no primeiro item de cada lista)", () => {
    const missing: string[] = [];
    const walk = (node: unknown, path: string, isFirstItem: boolean, ownName: string) => {
      if (Array.isArray(node)) {
        node.forEach((item, index) => walk(item, `${path}[${index}]`, index === 0, ownName));
        return;
      }
      if (typeof node !== "object" || node === null) return;
      const object = node as Record<string, unknown>;
      for (const [key, value] of Object.entries(object)) {
        if (key.startsWith("_comentario")) continue;
        if (isFirstItem) {
          const inner = Array.isArray(value) ? value[0] : value;
          const note =
            object[`_comentario_${key}`] ??
            (typeof inner === "object" && inner !== null ? (inner as Record<string, unknown>)[`_comentario_${key}`] : undefined);
          if (typeof note !== "string" || note.length < 20) missing.push(`${path}.${key}`);
        }
        walk(value, `${path}.${key}`, true, key);
      }
    };
    walk(template, "$", true, "");
    expect(missing).toEqual([]);
  });

  it("cada comentário refere um campo que existe (ou o bloco em que está)", () => {
    const orphans: string[] = [];
    const walk = (node: unknown, path: string, ownName: string) => {
      if (Array.isArray(node)) return node.forEach((item, i) => walk(item, `${path}[${i}]`, ownName));
      if (typeof node !== "object" || node === null) return;
      const object = node as Record<string, unknown>;
      for (const [key, value] of Object.entries(object)) {
        if (key.startsWith("_comentario_") && !["como_usar", "regras", "imagens"].includes(key.slice(12))) {
          const target = key.slice(12);
          if (!(target in object) && target !== ownName) orphans.push(`${path}.${key}`);
        }
        walk(value, `${path}.${key}`, key);
      }
    };
    walk(template, "$", "");
    expect(orphans).toEqual([]);
  });

  it("não fala com uma máquina: é escrito para uma pessoa", () => {
    expect(raw).not.toMatch(/\b(IA|AI agent|LLM|prompt|assistente virtual)\b/i);
  });

  it("os limites escritos nos comentários coincidem com o esquema (amostra)", () => {
    expect(raw).toContain("Máx. 120 caracteres");
    const tooLong = structuredClone(template) as { meta: { title: string } };
    tooLong.meta.title = "x".repeat(121);
    expect(siteContentSchema.safeParse(stripComments(tooLong)).success).toBe(false);
  });

  it("o conteúdo recusa um modelo mal preenchido e continua a recusar lixo", () => {
    const broken = structuredClone(template) as { projects: { id: string }[] };
    broken.projects[0]!.id = "id com espaços";
    expect(siteContentSchema.safeParse(stripComments(broken)).success).toBe(false);
    expect(siteContentSchema.safeParse(stripComments({ _comentario_x: "a" })).success).toBe(false);
  });
});

describe("stripComments", () => {
  it("remove chaves _comentario* em todos os níveis e mantém o resto", () => {
    expect(stripComments({ a: 1, _comentario: "x", b: [{ _comentario_c: "y", c: 2 }, "t"], d: { _comentario_d: "z", e: null } })).toEqual({
      a: 1,
      b: [{ c: 2 }, "t"],
      d: { e: null },
    });
  });
  it("não mexe em valores simples", () => {
    expect(stripComments("_comentario")).toBe("_comentario");
    expect(stripComments(null)).toBe(null);
  });
});
