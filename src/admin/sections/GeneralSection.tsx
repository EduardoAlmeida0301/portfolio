import { TextAreaField, TextField } from "../fields/Field";
import { Grid, Panel } from "./Panel";

export const GeneralSection = () => (
  <div className="space-y-6">
    <Panel title="Topo do site" description="A primeira coisa que os visitantes veem ao abrir o site.">
      <Grid>
        <TextField path="hero.greeting" label="Saudação" max={60} hint="Pequeno texto acima do nome (ex.: Hello, I'm)." />
        <TextField path="hero.name" label="Nome" max={80} />
      </Grid>
      <TextField path="hero.role" label="Título / profissão" max={120} />
      <TextAreaField path="hero.tagline" label="Frase de apresentação" max={400} rows={3} />
    </Panel>

    <Panel title="Marca" description="Aparece no canto superior esquerdo da barra de navegação.">
      <div className="max-w-xs">
        <TextField path="branding.initials" label="Iniciais" max={6} hint="Ex.: EA" />
      </div>
    </Panel>

    <Panel
      title="Título da página e pesquisa"
      description="O que aparece no separador do browser e nos resultados do Google ou ao partilhar o link."
    >
      <TextField path="meta.title" label="Título da página" max={120} />
      <TextAreaField path="meta.description" label="Descrição" max={300} rows={3} />
      <div className="max-w-md">
        <TextField path="meta.author" label="Autor" max={100} />
      </div>
    </Panel>

    <Panel title="Rodapé">
      <TextField path="footer.text" label="Texto do rodapé" max={200} hint="Escreve {year} para mostrar sempre o ano atual (ex.: © {year} O Meu Nome)." />
    </Panel>
  </div>
);
