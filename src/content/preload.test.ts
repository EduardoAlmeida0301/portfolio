import { describe, expect, it } from "vitest";
import { defaultContent } from "@shared/defaultContent";
import { pageImages } from "./preload";

describe("pageImages", () => {
  const project = defaultContent.projects[0]!;

  it("na página inicial espera pela foto e pelas capas dos projetos visíveis", () => {
    const content = structuredClone(defaultContent);
    content.projects[0]!.hidden = true;
    const images = pageImages(content, "/");

    expect(images).toContain(content.about.photo.src);
    expect(images).toContain(content.projects[1]!.image);
    expect(images).not.toContain(project.image);
  });

  it("na página de um projeto espera pela galeria desse projeto", () => {
    expect(pageImages(defaultContent, `/project/${project.id}`)).toEqual(project.gallery);
  });

  it("não espera por nada em páginas sem imagens", () => {
    expect(pageImages(defaultContent, "/project/nao-existe")).toEqual([]);
    expect(pageImages(defaultContent, "/uma/rota")).toEqual([]);
  });
});
