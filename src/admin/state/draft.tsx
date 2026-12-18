import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { siteContentSchema, type ContentEnvelope, type SiteContent } from "@shared/content";
import { getAt, insertAt, moveAt, removeAt, setAt } from "../lib/path";

export interface DraftApi {
  draft: SiteContent;
  /** Versão guardada na base de dados que serve de ponto de partida. */
  base: ContentEnvelope;
  dirty: boolean;
  errorCount: number;
  /** Primeiro erro de validação para um caminho exato (ex.: "projects.0.title"). */
  error: (path: string) => string | undefined;
  /** Quantos erros existem debaixo de um prefixo (ex.: "projects"). */
  errorsUnder: (prefix: string) => number;
  get: <T = unknown>(path: string) => T;
  set: (path: string, value: unknown) => void;
  insert: (path: string, item: unknown, index?: number) => void;
  remove: (path: string, index: number) => void;
  move: (path: string, from: number, to: number) => void;
  /** Substitui o rascunho inteiro (restauro de versão, importação). */
  replace: (content: SiteContent) => void;
  /** Marca o rascunho como guardado (nova base). */
  commit: (saved: ContentEnvelope) => void;
  /** Descarta alterações e volta ao que está guardado. */
  reset: () => void;
}

const DraftContext = createContext<DraftApi | null>(null);

export const useDraft = (): DraftApi => {
  const api = useContext(DraftContext);
  if (!api) throw new Error("useDraft tem de ser usado dentro de <DraftProvider>.");
  return api;
};

/** Compara por valor (JSON) para saber se há alterações por guardar. */
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export const DraftProvider = ({
  initial,
  initialDraft,
  onChange,
  children,
}: {
  initial: ContentEnvelope;
  /** Rascunho recuperado de uma sessão anterior (se existir). */
  initialDraft?: SiteContent;
  onChange?: (draft: SiteContent, base: ContentEnvelope) => void;
  children: ReactNode;
}) => {
  const [base, setBase] = useState(initial);
  const [draft, setDraft] = useState<SiteContent>(initialDraft ?? initial.content);

  // Avisa quem precisa de saber (ex.: cópia de segurança do rascunho).
  useEffect(() => {
    onChange?.(draft, base);
  }, [draft, base, onChange]);

  const { issues, normalized } = useMemo(() => {
    const result = siteContentSchema.safeParse(draft);
    return result.success
      ? { issues: [], normalized: result.data }
      : { issues: result.error.issues, normalized: draft };
  }, [draft]);

  const errors = useMemo(() => {
    const map = new Map<string, string>();
    for (const issue of issues) {
      const key = issue.path.join(".");
      if (!map.has(key)) map.set(key, issue.message);
    }
    return map;
  }, [issues]);

  const api = useMemo<DraftApi>(
    () => ({
      draft,
      base,
      // Compara a versão normalizada (sem strings vazias opcionais) com o que está guardado.
      dirty: !same(normalized, base.content),
      errorCount: errors.size,
      error: (path) => errors.get(path),
      errorsUnder: (prefix) => {
        let count = 0;
        for (const key of errors.keys()) if (key === prefix || key.startsWith(`${prefix}.`)) count += 1;
        return count;
      },
      get: <T,>(path: string) => getAt(draft, path) as T,
      // Atualizações funcionais: vários pedidos seguidos nunca perdem alterações.
      set: (path, value) => setDraft((d) => setAt(d, path, value)),
      insert: (path, item, index) => setDraft((d) => insertAt(d, path, item, index)),
      remove: (path, index) => setDraft((d) => removeAt(d, path, index)),
      move: (path, from, to) => setDraft((d) => moveAt(d, path, from, to)),
      replace: (content) => setDraft(content),
      commit: (saved) => {
        setBase(saved);
        setDraft(saved.content);
      },
      reset: () => setDraft(base.content),
    }),
    [draft, base, errors, normalized],
  );

  return <DraftContext.Provider value={api}>{children}</DraftContext.Provider>;
};
