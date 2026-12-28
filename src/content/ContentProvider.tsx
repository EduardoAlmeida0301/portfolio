import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { siteContentSchema, type SiteContent } from "@shared/content";
import { Button } from "@/components/ui/button";
import { preloadPage } from "@/content/preload";
import { fetchPublicContent } from "@/lib/api";

/** Tempo máximo por tentativa: a API não pode deixar o site a carregar para sempre. */
const REQUEST_TIMEOUT_MS = 15_000;

const ContentContext = createContext<SiteContent | null>(null);

/** Fornece conteúdo fixo (testes, pré-visualização no admin). */
export const StaticContentProvider = ({ content, children }: { content: SiteContent; children: ReactNode }) => (
  <ContentContext.Provider value={content}>{children}</ContentContext.Provider>
);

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

const UnavailableScreen = () => (
  <main
    className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-6 text-center"
    data-testid="content-unavailable"
  >
    <h1 className="text-2xl md:text-3xl font-bold">Site temporarily unavailable</h1>
    <p className="text-muted-foreground">Please try again in a few minutes.</p>
    <Button onClick={() => window.location.reload()}>Try again</Button>
  </main>
);

/**
 * Só mostra o site quando o conteúdo, as fontes e as imagens da página estiverem
 * prontos. Se a API falhar, mostra a página de indisponível: nunca conteúdo de
 * substituição (o perfil de demonstração é só para desenvolvimento).
 */
export const ContentProvider = ({ children }: { children: ReactNode }) => {
  const [content, setContent] = useState<SiteContent>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;

    const request = async (): Promise<SiteContent> => {
      const attempt = new AbortController();
      const cancel = () => attempt.abort();
      controller.signal.addEventListener("abort", cancel);
      const timeout = setTimeout(cancel, REQUEST_TIMEOUT_MS);
      try {
        const { content: received } = await fetchPublicContent(attempt.signal);
        // Nunca confia cegamente na resposta.
        return siteContentSchema.parse(received);
      } finally {
        clearTimeout(timeout);
        controller.signal.removeEventListener("abort", cancel);
      }
    };

    const load = async (attempt: number): Promise<void> => {
      try {
        const valid = await request();
        await preloadPage(valid, window.location.pathname);
        if (!controller.signal.aborted) setContent(valid);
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
  if (failed) return <UnavailableScreen />;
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
