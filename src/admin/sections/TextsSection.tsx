import { NAV_TARGETS, type SiteContent } from "@shared/content";
import { SelectField, TextField } from "../fields/Field";
import { ItemList } from "../fields/lists";
import { useDraft } from "../state/draft";
import { Grid, Panel } from "./Panel";

const TARGET_LABELS: Record<(typeof NAV_TARGETS)[number], string> = {
  about: "Sobre mim",
  journey: "Percurso",
  projects: "Projetos",
  contact: "Contacto",
};

const headings = [
  { key: "about", name: "Secção «Sobre mim»" },
  { key: "journey", name: "Secção «Percurso»" },
  { key: "projects", name: "Secção «Projetos»" },
] as const;

const labelGroups: { title: string; fields: { key: keyof SiteContent["ui"]; label: string }[] }[] = [
  {
    title: "Botões gerais",
    fields: [
      { key: "getInTouch", label: "Botão «Contactar» (barra de navegação)" },
      { key: "scroll", label: "Indicação de scroll (topo do site)" },
    ],
  },
  {
    title: "Página de um projeto",
    fields: [
      { key: "backToProjects", label: "Voltar aos projetos" },
      { key: "aboutProject", label: "Título «Sobre o projeto»" },
      { key: "keyFeatures", label: "Título «Funcionalidades»" },
      { key: "technologies", label: "Título «Tecnologias»" },
      { key: "viewManual", label: "Botão do manual" },
      { key: "liveDemo", label: "Botão da demonstração" },
      { key: "viewRepository", label: "Botão do repositório" },
      { key: "projectNotFound", label: "Mensagem de projeto inexistente" },
    ],
  },
  {
    title: "Janela de detalhes do percurso",
    fields: [
      { key: "timelineHardSkills", label: "Competências técnicas" },
      { key: "timelineSoftSkills", label: "Competências pessoais" },
      { key: "timelineHighlights", label: "Destaques" },
      { key: "typeWork", label: "Tipo: experiência profissional" },
      { key: "typeEducation", label: "Tipo: educação" },
      { key: "typeAchievement", label: "Tipo: conquista" },
      { key: "typeActivity", label: "Tipo: atividade" },
    ],
  },
];

export const TextsEditor = () => {
  const { get } = useDraft();
  const nav = get<SiteContent["navigation"]>("navigation") ?? [];
  return (
    <div className="space-y-6">
      <Panel title="Menu de navegação" description="Links da barra superior. Cada um leva a uma secção da página.">
        <ItemList
          path="navigation"
          noun="link"
          title={(i) => nav[i]?.label ?? ""}
          subtitle={(i) => (nav[i] ? TARGET_LABELS[nav[i]!.target] : "")}
          create={() => ({ label: "Novo link", target: NAV_TARGETS.find((t) => !nav.some((n) => n.target === t)) ?? "about" })}
          addLabel="Adicionar link"
          emptyText="O menu precisa de pelo menos um link."
          max={8}
          render={(i) => (
            <Grid>
              <TextField path={`navigation.${i}.label`} label="Texto" max={30} />
              <SelectField path={`navigation.${i}.target`} label="Leva a" options={NAV_TARGETS.map((value) => ({ value, label: TARGET_LABELS[value] }))} />
            </Grid>
          )}
        />
      </Panel>

      {headings.map(({ key, name }) => (
        <Panel key={key} title={name} description="O título é composto: «título» + parte destacada com a cor do tema.">
          <Grid cols={3}>
            <TextField path={`sections.${key}.eyebrow`} label="Sobretítulo" max={40} />
            <TextField path={`sections.${key}.title`} label="Título" max={60} />
            <TextField path={`sections.${key}.highlight`} label="Parte destacada" max={60} />
          </Grid>
        </Panel>
      ))}

      {labelGroups.map((group) => (
        <Panel key={group.title} title={group.title}>
          <Grid>
            {group.fields.map((field) => (
              <TextField key={field.key} path={`ui.${field.key}`} label={field.label} max={80} />
            ))}
          </Grid>
        </Panel>
      ))}
    </div>
  );
};
