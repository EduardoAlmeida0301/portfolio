import { SOCIAL_PLATFORMS, type SocialLink } from "@shared/content";
import { SelectField, TextAreaField, TextField } from "../fields/Field";
import { ItemList } from "../fields/lists";
import { ImageField } from "../fields/media";
import { useDraft } from "../state/draft";
import { Grid, Panel } from "./Panel";

const PLATFORM_LABELS: Record<(typeof SOCIAL_PLATFORMS)[number], string> = {
  github: "GitHub",
  linkedin: "LinkedIn",
  email: "Email",
  cv: "CV (ficheiro)",
};

export const ContactEditor = () => {
  const { get } = useDraft();
  const links = (get<SocialLink[] | undefined>("contact.links") ?? []) as SocialLink[];

  return (
    <div className="space-y-6">
      <Panel title="Texto da secção Contacto">
        <Grid cols={3}>
          <TextField path="sections.contact.eyebrow" label="Sobretítulo" max={40} />
          <TextField path="sections.contact.title" label="Título" max={60} />
          <TextField path="sections.contact.highlight" label="Parte destacada" max={60} hint="Aparece com a cor de destaque." />
        </Grid>
        <TextAreaField path="sections.contact.text" label="Texto" max={400} rows={3} />
      </Panel>

      <Panel title="Ligações" description="Aparecem no topo do site (ícones) e na secção Contacto. Cada rede só pode ser usada uma vez.">
        <ItemList
          path="contact.links"
          noun="ligação"
          title={(i) => links[i]?.label ?? ""}
          subtitle={(i) => links[i]?.url ?? ""}
          create={() => {
            const free = SOCIAL_PLATFORMS.find((platform) => !links.some((link) => link.platform === platform)) ?? "github";
            return {
              platform: free,
              label: PLATFORM_LABELS[free],
              url: free === "email" ? "mailto:nome@exemplo.com" : free === "cv" ? "/cv.pdf" : "https://",
            };
          }}
          addLabel="Adicionar ligação"
          emptyText="Sem ligações de contacto."
          max={4}
          render={(i) => (
            <>
              <Grid>
                <SelectField
                  path={`contact.links.${i}.platform`}
                  label="Rede"
                  options={SOCIAL_PLATFORMS.map((value) => ({ value, label: PLATFORM_LABELS[value] }))}
                  hint="Define o ícone usado."
                />
                <TextField path={`contact.links.${i}.label`} label="Nome" max={30} />
              </Grid>
              {links[i]?.platform === "cv" ? (
                <ImageField path={`contact.links.${i}.url`} label="Ficheiro do CV (PDF)" kind="file" hint="Carrega o teu CV em PDF ou cola um endereço (ex.: /cv.pdf)." />
              ) : (
                <TextField
                  path={`contact.links.${i}.url`}
                  label="Endereço"
                  hint="https://… para sites ou mailto:o-teu@email.com para email."
                />
              )}
              <TextField path={`contact.links.${i}.handle`} label="Texto visível (opcional)" max={80} hint="Ex.: @o-meu-utilizador. Se ficar vazio mostra o nome ou o email." />
            </>
          )}
        />
      </Panel>
    </div>
  );
};
