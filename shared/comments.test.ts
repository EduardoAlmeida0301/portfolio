import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultContent } from "./defaultContent";
import { EXPORT_INTRO, withComments } from "./comments";
import { siteContentSchema, stripComments } from "./content";

const template = JSON.parse(readFileSync(new URL("../docs/modelo-importacao.json", import.meta.url), "utf8")) as unknown;
const clone = () => structuredClone(defaultContent);
const exported = (content: unknown = defaultContent) => withComments(content, template, EXPORT_INTRO) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("withComments (exportar com explicações)", () => {
  it("não altera os dados: sem os comentários fica igual ao conteúdo", () => {
    expect(stripComments(exported())).toEqual(JSON.parse(JSON.stringify(defaultContent)));
  });

  it("o resultado volta a ser importável", () => {
    expect(siteContentSchema.safeParse(stripComments(JSON.parse(JSON.stringify(exported())))).success).toBe(true);
  });

  it("traz as notas gerais, com a introdução própria da exportação", () => {
    const out = exported();
    expect(out._comentario_como_usar).toBe(EXPORT_INTRO);
    expect(out._comentario_regras).toContain("OBRIGATÓRIOS");
    expect(out._comentario_imagens).toContain("https://");
  });

  it("explica cada campo, incluindo dentro dos blocos e listas (no primeiro item)", () => {
    const out = exported();
    expect(out.hero._comentario_name).toContain("80 caracteres");
    expect(out.meta._comentario_title).toBeTruthy();
    expect(out.projects[0]._comentario_title).toContain("120 caracteres");
    expect(out.projects[0]._comentario_projects).toBeTruthy();
    expect(out.timeline[0]._comentario_type).toContain("work");
    expect(out.about.photo._comentario_alt).toBeTruthy();
    expect(out.navigation[0]._comentario_target).toContain("about");
    expect(out.ui._comentario_typeWork).toBeTruthy();
    expect(out.about.hardSkills._comentario_items).toBeTruthy();
  });

  it("não repete as explicações nos itens seguintes das listas", () => {
    const out = exported();
    expect(Object.keys(out.projects[1]).some((key) => key.startsWith("_comentario"))).toBe(false);
    expect(Object.keys(out.timeline[1]).some((key) => key.startsWith("_comentario"))).toBe(false);
  });

  it("campos opcionais por preencher continuam explicados, a dizer que estão vazios", () => {
    const content = clone();
    delete content.projects[0]!.liveUrl;
    delete content.projects[0]!.hidden;
    const out = exported(content);
    expect(out.projects[0].liveUrl).toBeUndefined();
    expect(out.projects[0]._comentario_liveUrl).toContain("AGORA ESTÁ VAZIO");
    expect(out.projects[0]._comentario_hidden).toContain('"hidden"');
  });

  it("listas vazias ficam explicadas no bloco de cima", () => {
    const content = clone();
    content.projects = [];
    content.timeline = [];
    const out = exported(content);
    expect(out.projects).toEqual([]);
    expect(out._comentario_projects).toContain("AGORA ESTÁ VAZIO");
    expect(out._comentario_timeline).toContain("Descarregar modelo explicado");
    expect(siteContentSchema.safeParse(stripComments(out)).success).toBe(true);
  });

  it("aceita conteúdo inválido sem rebentar (exportar um rascunho com erros)", () => {
    expect(() => exported({ hero: { name: 5 }, projects: "x", extra: [1, { a: 1 }] })).not.toThrow();
    expect(() => exported(null)).not.toThrow();
  });

  it("conteúdo exportado e reimportado é idêntico", () => {
    const content = clone();
    content.hero.name = "Outro Nome";
    content.projects.reverse();
    const roundTrip = siteContentSchema.parse(stripComments(JSON.parse(JSON.stringify(exported(content)))));
    expect(roundTrip).toEqual(siteContentSchema.parse(content));
  });
});
