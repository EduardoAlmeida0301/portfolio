import { uniqueSlug } from "@shared/slug";
import type { Project } from "@shared/content";
import { SwitchField, TextAreaField, TextField } from "../fields/Field";
import { ChipsField, ItemList, StringListField } from "../fields/lists";
import { GalleryField, ImageField } from "../fields/media";
import { useDraft } from "../state/draft";
import { Grid, Panel } from "./Panel";

export const ProjectsEditor = () => {
  const { get } = useDraft();
  const projects = (get<Project[] | undefined>("projects") ?? []) as Project[];
  const ids = projects.map((project) => project.id);

  return (
    <div className="space-y-6">
      <Panel title="Projetos" description="Cada projeto tem um cartão na página principal e uma página própria com galeria e detalhes.">
        <ItemList
          path="projects"
          noun="projeto"
          title={(i) => projects[i]?.title ?? ""}
          subtitle={(i) => `/project/${projects[i]?.id ?? ""}`}
          hidden={(i) => Boolean(projects[i]?.hidden)}
          create={() => ({
            id: uniqueSlug("novo-projeto", ids),
            title: "Novo projeto",
            shortDescription: "Breve descrição do projeto.",
            fullDescription: "Descrição completa do projeto.",
            tags: [],
            image: "/projects/placeholder-new-project.svg",
            gallery: [],
            features: [],
          })}
          duplicate={(i) => ({
            ...structuredClone(projects[i]),
            id: uniqueSlug(`${projects[i]?.id}-copia`, ids),
            title: `${projects[i]?.title} (cópia)`,
          })}
          addLabel="Adicionar projeto"
          emptyText="Ainda não há projetos. A secção desaparece do site."
          max={40}
          render={(i) => {
            const base = `projects.${i}`;
            return (
              <>
                <SwitchField path={`${base}.hidden`} invert label="Visível no site" hint="Desliga para esconder o projeto (e a sua página) sem o apagar." />
                <TextField path={`${base}.title`} label="Título" max={120} />
                <TextAreaField path={`${base}.shortDescription`} label="Descrição curta" max={400} rows={3} hint="Aparece no cartão da página principal." />
                <TextAreaField path={`${base}.fullDescription`} label="Descrição completa" max={6000} rows={9} hint="Aparece na página do projeto." />
                <ImageField path={`${base}.image`} label="Imagem do cartão" alt="Imagem do cartão" />
                <GalleryField path={`${base}.gallery`} label="Galeria" max={30} />
                <ChipsField path={`${base}.tags`} label="Tecnologias" max={20} itemMax={40} placeholder="Ex.: Java (Enter para adicionar)" />
                <StringListField
                  path={`${base}.features`}
                  label="Funcionalidades principais"
                  itemLabel="Funcionalidade"
                  addLabel="Adicionar funcionalidade"
                  max={300}
                  rows={2}
                  single
                />
                <Grid>
                  <TextField path={`${base}.githubUrl`} label="Repositório (GitHub)" type="url" placeholder="https://github.com/…" hint="Opcional. Se ficar vazio, o botão não aparece." />
                  <TextField path={`${base}.liveUrl`} label="Demonstração online" type="url" placeholder="https://…" hint="Opcional." />
                </Grid>
                <ImageField path={`${base}.userManualUrl`} label="Manual do utilizador (PDF)" kind="file" hint="Opcional. Carrega um PDF ou cola um endereço." />
                <details className="rounded-lg border border-border p-3 text-sm">
                  <summary className="cursor-pointer font-medium">Avançado</summary>
                  <div className="mt-3 max-w-md">
                    <TextField
                      path={`${base}.id`}
                      label="Endereço da página"
                      max={80}
                      hint="Parte final do link (/project/…). Se o mudares, o link antigo deixa de funcionar."
                    />
                  </div>
                </details>
              </>
            );
          }}
        />
      </Panel>
    </div>
  );
};
