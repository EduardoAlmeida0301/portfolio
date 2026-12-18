/**
 * Junta as explicações do modelo (docs/modelo-importacao.json) ao conteúdo atual,
 * para que o ficheiro exportado venha tão bem explicado como o modelo.
 *
 * Convenção do modelo: as notas são chaves "_comentario_<campo>" junto de cada campo e,
 * nas listas, só o primeiro item as leva (os outros seriam repetição).
 */
import { COMMENT_KEY_PREFIX } from "./content";

type Json = unknown;
type Obj = Record<string, Json>;

const isObject = (value: Json): value is Obj => typeof value === "object" && value !== null && !Array.isArray(value);
const isComment = (key: string) => key.startsWith(COMMENT_KEY_PREFIX);
const noteOf = (value: Json): string | undefined => (typeof value === "string" ? value : undefined);

/** A nota de um campo: ao lado dele, ou (blocos e listas) dentro do próprio bloco. */
const findNote = (parent: Obj, key: string): string | undefined => {
  const sibling = noteOf(parent[`${COMMENT_KEY_PREFIX}_${key}`]);
  if (sibling) return sibling;
  const child = parent[key];
  const inner = Array.isArray(child) ? child[0] : child;
  return isObject(inner) ? noteOf(inner[`${COMMENT_KEY_PREFIX}_${key}`]) : undefined;
};

const annotate = (value: Json, model: Json, withNotes: boolean): Json => {
  if (Array.isArray(value)) {
    const modelItem = Array.isArray(model) ? model[0] : undefined;
    return value.map((item, index) => annotate(item, modelItem, withNotes && index === 0));
  }
  if (!isObject(value)) return value;
  if (!isObject(model) || !withNotes) {
    // sem explicações para este bloco: copia o conteúdo tal como está
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, annotate(item, undefined, false)]));
  }

  const out: Obj = {};
  const seen = new Set<string>();

  for (const [key, modelValue] of Object.entries(model)) {
    if (isComment(key)) {
      out[key] = modelValue; // nota do modelo (a do próprio bloco, a de um campo, ou uma nota geral)
      continue;
    }
    seen.add(key);
    const current = value[key];

    if (current === undefined) {
      // campo opcional que não está preenchido: a explicação não se perde
      const note = findNote(model, key);
      if (note) {
        out[`${COMMENT_KEY_PREFIX}_${key}`] =
          `${note} AGORA ESTÁ VAZIO: para o usar, acrescenta a este bloco a linha "${key}" com o valor.`;
      }
      continue;
    }

    if (Array.isArray(current) && current.length === 0 && Array.isArray(modelValue) && isObject(modelValue[0])) {
      // lista de blocos vazia: não há primeiro item onde pôr a nota
      const note = findNote(model, key);
      if (note) {
        out[`${COMMENT_KEY_PREFIX}_${key}`] =
          `${note} AGORA ESTÁ VAZIO: para acrescentar um item, copia um bloco do modelo explicado (botão 'Descarregar modelo explicado').`;
      }
      out[key] = [];
      continue;
    }

    out[key] = annotate(current, modelValue, true);
  }

  for (const [key, item] of Object.entries(value)) {
    if (!seen.has(key) && !isComment(key)) out[key] = annotate(item, undefined, false);
  }
  return out;
};

/** Conteúdo atual + explicações do modelo. `intro` substitui a nota "como usar" do topo. */
export const withComments = (content: unknown, template: unknown, intro?: string): unknown => {
  const annotated = annotate(content, template, true);
  if (intro && isObject(annotated) && COMMENT_KEY_PREFIX + "_como_usar" in annotated) {
    annotated[`${COMMENT_KEY_PREFIX}_como_usar`] = intro;
  }
  return annotated;
};

export const EXPORT_INTRO =
  "CÓPIA DO CONTEÚDO ATUAL DO SITE, com explicações junto de cada campo. Para a usar: edita os valores que quiseres e, no painel /admin, em 'Versões', carrega em 'Importar (JSON)'. O conteúdo entra como rascunho, sem mexer no site; revê-o e carrega em 'Guardar'. Ao guardar, o que estava no site fica guardado como uma versão anterior, por isso nunca se perde nada.";
