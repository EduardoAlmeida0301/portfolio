import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { siteContentSchema, type SiteContent } from "@shared/content";
import { defaultContent } from "@shared/defaultContent";
import { fetchPublicContent } from "@/lib/api";

const CACHE_KEY = "portfolio:content:v1";

const ContentContext = createContext<SiteContent | null>(null);

/** Fornece conteúdo fixo (testes, pré-visualização no admin). */
export const StaticContentProvider = ({ content, children }: { content: SiteContent; children: ReactNode }) => (
  <ContentContext.Provider value={content}>{children}</ContentContext.Provider>
);

/** Última versão válida guardada no browser: o site abre instantaneamente. */
const readCache = (): SiteContent | undefined => {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return undefined;
    const parsed = siteContentSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
};

const writeCache = (content: SiteContent): void => {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(content));
  } catch {
    /* quota cheia ou modo privado: ignora */
  }
};

const LoadingScreen = () => (
  <div
    role="status"
    aria-live="polite"
    className="min-h-screen bg-background flex items-center justify-center"
    data-testid="content-loading"
  >
    <div className="h-10 w-10 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
    <span className="sr-only">A carregar…</span>
  </div>
);

/**
 * Carrega o conteúdo da API. Se falhar (API em baixo, sem rede), usa a cópia
 * local ou o conteúdo por omissão: o site nunca fica em branco.
 */
export const ContentProvider = ({ children }: { children: ReactNode }) => {
  const cached = useMemo(readCache, []);
  const [content, setContent] = useState<SiteContent | undefined>(cached);
  const [failed, setFailed] = useState(false);

  // Mostra já a cópia local (se existir) e reconfirma com o servidor em segundo plano.
  useEffect(() => {
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;

    const load = async (attempt: number): Promise<void> => {
      try {
        const { content: received } = await fetchPublicContent(controller.signal);
        // Nunca confia cegamente na resposta: conteúdo inválido cai para a cópia local ou o conteúdo por omissão.
        const valid = siteContentSchema.parse(received);
        setContent(valid);
        setFailed(false);
        writeCache(valid);
      } catch {
        if (controller.signal.aborted) return;
        if (attempt < 1) retry = setTimeout(() => void load(attempt + 1), 1000);
        else setFailed(true);
      }
    };

    void load(0);
    return () => {
      controller.abort();
      if (retry) clearTimeout(retry);
    };
  }, []);

  if (content) return <ContentContext.Provider value={content}>{children}</ContentContext.Provider>;
  if (failed) return <ContentContext.Provider value={defaultContent}>{children}</ContentContext.Provider>;
  return <LoadingScreen />;
};

export const useContent = (): SiteContent => {
  const content = useContext(ContentContext);
  if (!content) throw new Error("useContent tem de ser usado dentro de <ContentProvider>.");
  return content;
};

/** Mantém título e descrição da página em sintonia com o conteúdo. */
export const useDocumentMeta = (): void => {
  const { meta } = useContent();
  useEffect(() => {
    document.title = meta.title;
    const set = (selector: string, attr: string, value: string) => {
      document.querySelector(selector)?.setAttribute(attr, value);
    };
    set('meta[name="description"]', "content", meta.description);
    set('meta[name="author"]', "content", meta.author);
    set('meta[property="og:title"]', "content", meta.title);
    set('meta[property="og:description"]', "content", meta.description);
  }, [meta]);
};

/** Esquece a cópia local (chamado depois de guardar no admin, para o site mostrar já a versão nova). */
export const clearContentCache = (): void => {
  try {
    window.localStorage.removeItem(CACHE_KEY);
  } catch {
    /* ignora */
  }
};
