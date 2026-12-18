import { uniqueSlug } from "@shared/slug";
import type { TimelineItem } from "@shared/content";
import { SelectField, SwitchField, TextAreaField, TextField } from "../fields/Field";
import { ChipsField, ItemList, StringListField } from "../fields/lists";
import { ImageField } from "../fields/media";
import { useDraft } from "../state/draft";
import { Grid, Panel } from "./Panel";

const TYPES = [
  { value: "work", label: "Experiência profissional" },
  { value: "education", label: "Educação" },
  { value: "achievement", label: "Conquista" },
  { value: "activity", label: "Atividade" },
];

export const JourneyEditor = () => {
  const { get, draft } = useDraft();
  const items = (get<TimelineItem[] | undefined>("timeline") ?? []) as TimelineItem[];

  return (
    <div className="space-y-6">
      <Panel
        title="Percurso"
        description="Os itens aparecem no site pela ordem desta lista (o mais recente primeiro costuma funcionar melhor). Usa as setas para reordenar."
      >
        <ItemList
          path="timeline"
          noun="item"
          title={(i) => items[i]?.title ?? ""}
          subtitle={(i) => [items[i]?.year, items[i]?.company].filter(Boolean).join(" · ")}
          hidden={(i) => Boolean(items[i]?.hidden)}
          create={() => ({
            id: uniqueSlug(`${new Date().getFullYear()}-novo-item`, items.map((item) => item.id)),
            year: String(new Date().getFullYear()),
            title: "Novo item",
            company: "Entidade",
            description: "Descrição curta do que fizeste.",
            type: "work",
          })}
          duplicate={(i) => ({
            ...structuredClone(items[i]),
            id: uniqueSlug(`${items[i]?.id}-copia`, items.map((item) => item.id)),
            title: `${items[i]?.title} (cópia)`,
          })}
          addLabel="Adicionar item ao percurso"
          emptyText="O percurso está vazio. A secção desaparece do site."
          max={40}
          render={(i) => {
            const base = `timeline.${i}`;
            return (
              <>
                <SwitchField path={`${base}.hidden`} invert label="Visível no site" hint="Desliga para esconder sem apagar." />
                <Grid>
                  <TextField path={`${base}.title`} label="Título" max={120} />
                  <TextField path={`${base}.company`} label="Entidade / local" max={120} />
                  <TextField path={`${base}.year`} label="Ano" max={20} hint="Mostrado na linha do tempo." />
                  <SelectField path={`${base}.type`} label="Tipo" options={TYPES} />
                </Grid>
                <TextAreaField path={`${base}.description`} label="Descrição curta" max={500} rows={3} />

                <div className="space-y-5 rounded-xl border border-dashed border-border p-4">
                  <div>
                    <h4 className="font-medium">Janela de detalhes</h4>
                    <p className="text-xs text-muted-foreground">Aparece quando o visitante carrega no item. Tudo opcional.</p>
                  </div>
                  <Grid cols={3}>
                    <TextField path={`${base}.popup.startDate`} label="Início" max={40} hint="Ex.: Sep 2024" />
                    <TextField path={`${base}.popup.endDate`} label="Fim" max={40} hint="Ex.: Present" />
                    <TextField path={`${base}.popup.location`} label="Local" max={120} />
                  </Grid>
                  <TextAreaField path={`${base}.popup.summary`} label="Resumo" max={2000} rows={4} />
                  <ChipsField path={`${base}.popup.hardSkills`} label="Competências técnicas" max={30} itemMax={60} />
                  <ChipsField path={`${base}.popup.softSkills`} label="Competências pessoais" max={30} itemMax={60} />
                  <StringListField
                    path={`${base}.popup.highlights`}
                    label="Destaques"
                    itemLabel="Destaque"
                    addLabel="Adicionar destaque"
                    max={300}
                    rows={2}
                    single
                  />
                  <ImageField path={`${base}.popup.image`} label="Imagem (opcional)" />
                </div>

                <details className="rounded-lg border border-border p-3 text-sm">
                  <summary className="cursor-pointer font-medium">Avançado</summary>
                  <div className="mt-3 max-w-md">
                    <TextField path={`${base}.id`} label="Identificador" max={80} hint="Interno. Só letras, números e hífenes. Tem de ser único." />
                  </div>
                </details>
              </>
            );
          }}
        />
      </Panel>
      {draft.timeline.length > 0 && <p className="text-xs text-muted-foreground">{draft.timeline.filter((t) => !t.hidden).length} itens visíveis no site.</p>}
    </div>
  );
};
