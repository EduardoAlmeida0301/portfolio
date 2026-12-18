import { describe, expect, it } from "vitest";
import { defaultContent } from "@shared/defaultContent";
import { diffContent } from "./diff";

const clone = () => structuredClone(defaultContent);

describe("diffContent", () => {
  it("conteúdo igual não tem diferenças", () => {
    expect(diffContent(defaultContent, clone())).toEqual([]);
  });

  it("deteta mudança de texto e diz onde", () => {
    const next = clone();
    next.hero.name = "Outro Nome";
    next.projects[0]!.title = "Novo título";
    const changes = diffContent(defaultContent, next);
    expect(changes).toContainEqual(expect.objectContaining({ section: "Geral", field: "Nome", kind: "changed", before: defaultContent.hero.name, after: "Outro Nome" }));
    expect(changes).toContainEqual(expect.objectContaining({ section: "Projetos", field: "Título", where: "Projeto «Novo título»", after: "Novo título" }));
  });

  it("deteta projetos adicionados e removidos", () => {
    const next = clone();
    const removed = next.projects.shift()!;
    next.projects.push({ ...removed, id: "novo-projeto", title: "Novo" });
    const changes = diffContent(defaultContent, next);
    expect(changes).toContainEqual(expect.objectContaining({ kind: "removed", field: `Projeto «${removed.title}»` }));
    expect(changes).toContainEqual(expect.objectContaining({ kind: "added", field: "Projeto «Novo»" }));
  });

  it("deteta mudança de ordem sem falsos positivos", () => {
    const next = clone();
    next.projects.reverse();
    const changes = diffContent(defaultContent, next);
    expect(changes).toEqual([expect.objectContaining({ kind: "reordered", section: "Projetos" })]);
  });

  it("mostra o que entrou e saiu nas listas", () => {
    const next = clone();
    next.about.hardSkills.items = [...next.about.hardSkills.items.slice(1), "Zig"];
    const [change] = diffContent(defaultContent, next);
    expect(change).toMatchObject({ kind: "list", field: "Competências técnicas", addedItems: ["Zig"], removedItems: [defaultContent.about.hardSkills.items[0]] });
  });

  it("ignora campos vazios equivalentes (hidden: false ≈ sem valor)", () => {
    const next = clone();
    next.projects[0] = { ...next.projects[0]!, hidden: false };
    next.timeline[0] = { ...next.timeline[0]!, hidden: undefined };
    expect(diffContent(defaultContent, next)).toEqual([]);
  });

  it("deteta esconder um projeto e campos opcionais que surgem", () => {
    const next = clone();
    next.projects[1] = { ...next.projects[1]!, hidden: true, liveUrl: "https://example.com/x" };
    const changes = diffContent(defaultContent, next);
    expect(changes.map((c) => `${c.field}:${c.kind}`)).toEqual(expect.arrayContaining(["Escondido:added", "Demonstração online:added"]));
  });

  it("aceita versões antigas sem campos novos e lixo inesperado", () => {
    expect(() => diffContent({ hero: { name: "A" } }, defaultContent)).not.toThrow();
    expect(() => diffContent(null, defaultContent)).not.toThrow();
    expect(() => diffContent(defaultContent, "x")).not.toThrow();
  });
});
