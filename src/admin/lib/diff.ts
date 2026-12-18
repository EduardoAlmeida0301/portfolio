/**
 * Compara duas versões do conteúdo e devolve uma lista de alterações legíveis,
 * agrupadas pelas secções do painel. Não depende do schema: funciona com versões antigas.
 */

export type ChangeKind = "changed" | "added" | "removed" | "list" | "reordered";

export interface Change {
  section: string;
  /** Onde: "Projeto «Lumen»" ou "" para campos soltos. */
  where: string;
  /** O quê: "Título", "Descrição curta"… */
  field: string;
  kind: ChangeKind;
  before?: string;
  after?: string;
  addedItems?: string[];
  removedItems?: string[];
}

type Json = unknown;
const isObject = (value: Json): value is Record<string, Json> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Vazio equivalente: não conta como alteração passar de "sem valor" a false, "" ou []. */
const isEmpty = (value: Json): boolean =>
  value === undefined || value === null || value === "" || value === false || (Array.isArray(value) && value.length === 0);

const SECTION_BY_ROOT: Record<string, string> = {
  hero: "Geral",
  branding: "Geral",
  meta: "Geral",
  footer: "Geral",
  about: "Sobre mim",
  timeline: "Percurso",
  projects: "Projetos",
  contact: "Contactos",
  navigation: "Textos",
  sections: "Textos",
  ui: "Textos",
};

export const SECTION_ORDER = ["Geral", "Sobre mim", "Percurso", "Projetos", "Contactos", "Textos", "Outros"];

const sectionFor = (path: string[]): string => {
  if (path[0] === "sections" && path[1] === "contact") return "Contactos";
  return SECTION_BY_ROOT[path[0] ?? ""] ?? "Outros";
};

const FIELD_LABELS: Record<string, string> = {
  "meta.title": "Título da página",
  "meta.description": "Descrição da página",
  "meta.author": "Autor",
  "branding.initials": "Iniciais",
  "hero.greeting": "Saudação",
  "hero.name": "Nome",
  "hero.role": "Título / profissão",
  "hero.tagline": "Frase de apresentação",
  "footer.text": "Texto do rodapé",
  "about.photo.src": "Fotografia",
  "about.photo.alt": "Texto alternativo da fotografia",
  "about.story.title": "Título da história",
  "about.story.paragraphs": "Parágrafos da história",
  "about.hardSkills.title": "Título das competências técnicas",
  "about.hardSkills.description": "Descrição das competências técnicas",
  "about.hardSkills.items": "Competências técnicas",
  "about.softSkills.title": "Título das competências pessoais",
  "about.softSkills.description": "Descrição das competências pessoais",
  "about.softSkills.items": "Competências pessoais",
  "about.quickFacts.*.value": "Valor",
  "about.quickFacts.*.label": "Descrição",
  "timeline.*.id": "Identificador",
  "timeline.*.year": "Ano",
  "timeline.*.title": "Título",
  "timeline.*.company": "Entidade / local",
  "timeline.*.description": "Descrição curta",
  "timeline.*.type": "Tipo",
  "timeline.*.hidden": "Escondido",
  "timeline.*.popup.startDate": "Início",
  "timeline.*.popup.endDate": "Fim",
  "timeline.*.popup.location": "Local",
  "timeline.*.popup.summary": "Resumo",
  "timeline.*.popup.hardSkills": "Competências técnicas",
  "timeline.*.popup.softSkills": "Competências pessoais",
  "timeline.*.popup.highlights": "Destaques",
  "timeline.*.popup.image": "Imagem",
  "projects.*.id": "Endereço da página",
  "projects.*.title": "Título",
  "projects.*.shortDescription": "Descrição curta",
  "projects.*.fullDescription": "Descrição completa",
  "projects.*.tags": "Tecnologias",
  "projects.*.image": "Imagem do cartão",
  "projects.*.gallery": "Galeria",
  "projects.*.features": "Funcionalidades",
  "projects.*.githubUrl": "Repositório (GitHub)",
  "projects.*.liveUrl": "Demonstração online",
  "projects.*.userManualUrl": "Manual do utilizador",
  "projects.*.hidden": "Escondido",
  "contact.links.*.platform": "Rede",
  "contact.links.*.url": "Endereço",
  "contact.links.*.label": "Nome",
  "contact.links.*.handle": "Texto visível",
  "navigation.*.label": "Texto do menu",
  "navigation.*.target": "Destino do menu",
  "sections.*.eyebrow": "Sobretítulo",
  "sections.*.title": "Título",
  "sections.*.highlight": "Parte destacada",
  "sections.*.text": "Texto",
};

const CONTAINERS: Record<string, { noun: string; name: (item: Record<string, Json>) => string }> = {
  timeline: { noun: "Percurso", name: (i) => String(i.title ?? i.id ?? "") },
  projects: { noun: "Projeto", name: (i) => String(i.title ?? i.id ?? "") },
  "contact.links": { noun: "Ligação", name: (i) => String(i.label ?? i.platform ?? "") },
  navigation: { noun: "Menu", name: (i) => String(i.label ?? i.target ?? "") },
  "about.quickFacts": { noun: "Facto rápido", name: (i) => String(i.label ?? i.value ?? "") },
};

const SECTION_NAMES: Record<string, string> = { about: "Sobre mim", journey: "Percurso", projects: "Projetos", contact: "Contactos" };

const pathKey = (path: string[], wild: boolean[]): string => path.map((part, i) => (wild[i] ? "*" : part)).join(".");

const fieldLabel = (path: string[], wild: boolean[]): string => {
  const key = pathKey(path, wild);
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  // sections.<qual>.<campo>: a secção entra no texto
  if (path[0] === "sections" && path.length === 3) {
    const base = FIELD_LABELS[`sections.*.${path[2]}`] ?? path[2]!;
    return `${base} (secção ${SECTION_NAMES[path[1]!] ?? path[1]})`;
  }
  if (path[0] === "ui") return `Texto «${path[1]}»`;
  return path.filter((_, i) => !wild[i]).join(" › ");
};

const show = (value: Json): string => {
  if (isEmpty(value)) return "(vazio)";
  if (typeof value === "boolean") return value ? "sim" : "não";
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return JSON.stringify(value);
};

const itemKey = (item: Json, index: number, list: Json[]): string => {
  if (isObject(item)) {
    for (const key of ["id", "platform", "target"]) {
      const value = item[key];
      if (typeof value === "string" && value) return `${key}:${value}`;
    }
  }
  void list;
  return `#${index}`;
};

export const diffContent = (before: Json, after: Json): Change[] => {
  const changes: Change[] = [];

  const walk = (a: Json, b: Json, path: string[], wild: boolean[], where: string) => {
    if (isObject(a) || isObject(b)) {
      const left = isObject(a) ? a : {};
      const right = isObject(b) ? b : {};
      if (!isObject(a) && !isEmpty(a)) return void push(path, wild, where, a, b);
      if (!isObject(b) && !isEmpty(b)) return void push(path, wild, where, a, b);
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
        if (key === "schemaVersion") continue;
        walk(left[key], right[key], [...path, key], [...wild, false], where);
      }
      return;
    }

    if (Array.isArray(a) || Array.isArray(b)) {
      const left = Array.isArray(a) ? a : [];
      const right = Array.isArray(b) ? b : [];
      const pathStr = path.join(".");
      const container = CONTAINERS[pathStr];

      if (container && [...left, ...right].every(isObject)) {
        const lk = left.map((item, i) => itemKey(item, i, left));
        const rk = right.map((item, i) => itemKey(item, i, right));
        const matched = lk.filter((key) => rk.includes(key));
        const section = sectionFor(path);

        lk.forEach((key, i) => {
          if (rk.includes(key)) return;
          const item = left[i] as Record<string, Json>;
          changes.push({ section, where: "", field: `${container.noun} «${container.name(item)}»`, kind: "removed" });
        });
        rk.forEach((key, i) => {
          if (lk.includes(key)) return;
          const item = right[i] as Record<string, Json>;
          changes.push({ section, where: "", field: `${container.noun} «${container.name(item)}»`, kind: "added" });
        });
        for (const key of matched) {
          const li = lk.indexOf(key);
          const ri = rk.indexOf(key);
          const l = left[li] as Record<string, Json>;
          const r = right[ri] as Record<string, Json>;
          walk(l, r, [...path, String(ri)], [...wild, true], `${container.noun} «${container.name(r)}»`);
        }
        const orderBefore = matched.join("|");
        const orderAfter = rk.filter((key) => matched.includes(key)).join("|");
        if (orderBefore !== orderAfter) changes.push({ section, where: "", field: `Ordem (${container.noun.toLowerCase()})`, kind: "reordered" });
        return;
      }

      // listas de texto (competências, tecnologias, parágrafos, galeria…)
      const ls = left.map(show);
      const rs = right.map(show);
      const removedItems = ls.filter((s) => !rs.includes(s));
      const addedItems = rs.filter((s) => !ls.includes(s));
      const label = fieldLabel(path, wild);
      if (removedItems.length || addedItems.length) {
        changes.push({ section: sectionFor(path), where, field: label, kind: "list", addedItems, removedItems });
      } else if (ls.join("\u0000") !== rs.join("\u0000")) {
        changes.push({ section: sectionFor(path), where, field: label, kind: "reordered" });
      }
      return;
    }

    if (isEmpty(a) && isEmpty(b)) return;
    if (a === b) return;
    push(path, wild, where, a, b);
  };

  const push = (path: string[], wild: boolean[], where: string, a: Json, b: Json) => {
    changes.push({
      section: sectionFor(path),
      where,
      field: fieldLabel(path, wild),
      kind: isEmpty(a) ? "added" : isEmpty(b) ? "removed" : "changed",
      before: show(a),
      after: show(b),
    });
  };

  walk(before, after, [], [], "");

  return changes.sort((x, y) => SECTION_ORDER.indexOf(x.section) - SECTION_ORDER.indexOf(y.section));
};
