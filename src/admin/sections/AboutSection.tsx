import { ChipsField, ItemList, StringListField } from "../fields/lists";
import { ImageField } from "../fields/media";
import { TextField } from "../fields/Field";
import { useDraft } from "../state/draft";
import { Grid, Panel } from "./Panel";

export const AboutEditor = () => {
  const { get } = useDraft();
  return (
    <div className="space-y-6">
      <Panel title="Fotografia">
        <ImageField path="about.photo.src" label="Fotografia" alt="Fotografia atual" />
        <TextField path="about.photo.alt" label="Texto alternativo" max={160} hint="Descrição para leitores de ecrã e quando a imagem não carrega." />
      </Panel>

      <Panel title="A minha história" description="Cada parágrafo aparece como um bloco de texto separado.">
        <div className="max-w-md">
          <TextField path="about.story.title" label="Título do cartão" max={60} />
        </div>
        <StringListField path="about.story.paragraphs" label="Parágrafos" itemLabel="Parágrafo" addLabel="Adicionar parágrafo" max={1500} rows={5} />
      </Panel>

      <Panel title="Competências técnicas">
        <Grid>
          <TextField path="about.hardSkills.title" label="Título" max={60} />
          <TextField path="about.hardSkills.description" label="Descrição" max={200} />
        </Grid>
        <ChipsField path="about.hardSkills.items" label="Competências" max={60} itemMax={60} placeholder="Ex.: TypeScript (Enter para adicionar)" />
      </Panel>

      <Panel title="Competências pessoais">
        <Grid>
          <TextField path="about.softSkills.title" label="Título" max={60} />
          <TextField path="about.softSkills.description" label="Descrição" max={200} />
        </Grid>
        <ChipsField path="about.softSkills.items" label="Competências" max={60} itemMax={60} placeholder="Ex.: Teamwork (Enter para adicionar)" />
      </Panel>

      <Panel title="Factos rápidos" description="Até 4 números em destaque (ex.: 8 · Projetos pessoais).">
        <ItemList
          path="about.quickFacts"
          noun="facto"
          title={(i) => `${get<string>(`about.quickFacts.${i}.value`) ?? ""} ${get<string>(`about.quickFacts.${i}.label`) ?? ""}`.trim()}
          create={() => ({ value: "0", label: "Novo facto" })}
          addLabel="Adicionar facto"
          emptyText="Sem factos rápidos. A zona desaparece do site."
          max={4}
          render={(i) => (
            <Grid>
              <TextField path={`about.quickFacts.${i}.value`} label="Valor" max={20} hint="Ex.: 8 ou 2nd" />
              <TextField path={`about.quickFacts.${i}.label`} label="Descrição" max={40} hint="Ex.: Personal Projects" />
            </Grid>
          )}
        />
      </Panel>
    </div>
  );
};
