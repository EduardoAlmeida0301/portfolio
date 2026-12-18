import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import { AlertTriangle, Check, ExternalLink, FolderKanban, History, Home, Loader2, LogOut, Mail, Milestone, Save, Type, Undo2, User } from "lucide-react";
import { toast } from "sonner";
import { siteContentSchema, type ContentEnvelope, type SiteContent } from "@shared/content";
import { ApiRequestError } from "@/lib/api";
import { clearContentCache } from "@/content/ContentProvider";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import ThemeToggle from "@/components/ThemeToggle";
import { cn } from "@/lib/utils";
import { adminApi } from "./adminApi";
import { DraftProvider, useDraft } from "./state/draft";
import { GeneralSection } from "./sections/GeneralSection";
import { AboutEditor } from "./sections/AboutSection";
import { JourneyEditor } from "./sections/JourneySection";
import { ProjectsEditor } from "./sections/ProjectsSection";
import { ContactEditor } from "./sections/ContactEditor";
import { TextsEditor } from "./sections/TextsSection";
import { BackupsEditor } from "./sections/BackupsSection";

interface SectionDef {
  id: string;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  /** Prefixos de caminhos de validação que pertencem a esta secção (para contar erros). */
  prefixes: string[];
}

const SECTIONS: SectionDef[] = [
  { id: "geral", label: "Geral", description: "Topo do site, marca, título da página e rodapé.", icon: Home, prefixes: ["hero", "branding", "meta", "footer"] },
  { id: "sobre", label: "Sobre mim", description: "Fotografia, história, competências e factos rápidos.", icon: User, prefixes: ["about"] },
  { id: "percurso", label: "Percurso", description: "Experiência, educação, conquistas e atividades.", icon: Milestone, prefixes: ["timeline"] },
  { id: "projetos", label: "Projetos", description: "Os teus projetos, galerias e ligações.", icon: FolderKanban, prefixes: ["projects"] },
  { id: "contactos", label: "Contactos", description: "Redes, email e CV.", icon: Mail, prefixes: ["contact", "sections.contact"] },
  { id: "textos", label: "Textos", description: "Menu, títulos das secções e etiquetas.", icon: Type, prefixes: ["navigation", "sections.about", "sections.journey", "sections.projects", "ui"] },
  { id: "versoes", label: "Versões", description: "Histórico, exportar, importar e repor.", icon: History, prefixes: [] },
];

const DRAFT_KEY = "portfolio:admin:draft:v1";

/** Guarda o rascunho no separador (sessionStorage) para não o perder se a sessão expirar ou a página recarregar. */
const readStoredDraft = (revision: number): SiteContent | undefined => {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return undefined;
    const stored = JSON.parse(raw) as { revision?: number; draft?: unknown };
    if (stored.revision !== revision) return undefined;
    const parsed = siteContentSchema.safeParse(stored.draft);
    return parsed.success ? parsed.data : (stored.draft as SiteContent);
  } catch {
    return undefined;
  }
};

const sectionFor = (path: string): string | undefined =>
  SECTIONS.find((section) => section.prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}.`)))?.id;

/* -------------------------------------------------------------------------- */

interface DashboardProps {
  email: string;
  onSessionExpired: () => void;
  onLogout: () => void;
}

export const Dashboard = (props: DashboardProps) => {
  const [envelope, setEnvelope] = useState<ContentEnvelope | null>(null);
  const [failed, setFailed] = useState(false);
  const { onSessionExpired } = props;

  const load = useCallback(() => {
    setFailed(false);
    adminApi
      .loadContent()
      .then(setEnvelope)
      .catch((error) => {
        if (error instanceof ApiRequestError && error.status === 401) onSessionExpired();
        else setFailed(true);
      });
  }, [onSessionExpired]);

  useEffect(load, [load]);

  const persistDraft = useCallback((draft: SiteContent, base: ContentEnvelope) => {
    try {
      const dirty = JSON.stringify(siteContentSchema.safeParse(draft).data ?? draft) !== JSON.stringify(base.content);
      if (dirty) window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ revision: base.revision, draft }));
      else window.sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* sem espaço ou bloqueado: ignora */
    }
  }, []);

  const recovered = useMemo(() => (envelope ? readStoredDraft(envelope.revision) : undefined), [envelope]);

  if (failed) {
    return (
      <main className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p role="alert">Não foi possível carregar o conteúdo.</p>
        <Button onClick={load}>Tentar novamente</Button>
      </main>
    );
  }
  if (!envelope) {
    return (
      <div role="status" className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
        <span className="sr-only">A carregar conteúdo…</span>
      </div>
    );
  }

  return (
    <DraftProvider initial={envelope} initialDraft={recovered} onChange={persistDraft}>
      <Editor {...props} recoveredNotice={recovered !== undefined} />
    </DraftProvider>
  );
};

/* -------------------------------------------------------------------------- */

const Editor = ({ email, onSessionExpired, onLogout, recoveredNotice }: DashboardProps & { recoveredNotice: boolean }) => {
  const { draft, base, dirty, errorCount, errorsUnder, commit, reset } = useDraft();
  const [active, setActive] = useState(() => {
    const hash = window.location.hash.replace("#", "");
    return SECTIONS.some((section) => section.id === hash) ? hash : "geral";
  });
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const current = SECTIONS.find((section) => section.id === active) ?? SECTIONS[0]!;

  const go = useCallback((id: string) => {
    setActive(id);
    window.history.replaceState(null, "", `#${id}`);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    if (recoveredNotice) toast.info("Recuperámos as alterações que ainda não tinhas guardado.");
  }, [recoveredNotice]);

  // Aviso ao sair com alterações por guardar.
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const afterSave = useCallback(
    (saved: ContentEnvelope) => {
      commit(saved);
      clearContentCache();
    },
    [commit],
  );

  const firstErrorSection = (): string | undefined => {
    const result = siteContentSchema.safeParse(draft);
    if (result.success) return undefined;
    for (const issue of result.error.issues) {
      const section = sectionFor(issue.path.join("."));
      if (section) return section;
    }
    return undefined;
  };

  const save = useCallback(
    async (overrideRevision?: number) => {
      if (saving) return;
      const parsed = siteContentSchema.safeParse(draft);
      if (!parsed.success) {
        const target = firstErrorSection();
        toast.error(`Há ${errorCount} ${errorCount === 1 ? "campo" : "campos"} por corrigir antes de guardar.`);
        if (target) go(target);
        return;
      }
      setSaving(true);
      try {
        afterSave(await adminApi.saveContent(overrideRevision ?? base.revision, parsed.data));
        toast.success("Guardado. O site público atualiza em cerca de 30 segundos.");
      } catch (caught) {
        if (caught instanceof ApiRequestError && caught.status === 401) onSessionExpired();
        else if (caught instanceof ApiRequestError && caught.status === 409) setConflict(true);
        else if (caught instanceof ApiRequestError && caught.status === 422) toast.error("O servidor encontrou erros no conteúdo. Revê os campos assinalados.");
        else toast.error(caught instanceof ApiRequestError ? caught.message : "Não foi possível guardar.");
      } finally {
        setSaving(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [saving, draft, base.revision, errorCount, afterSave, onSessionExpired, go],
  );

  // Ctrl/Cmd + S
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (dirty) void save();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [dirty, save]);

  const resolveConflict = async (mode: "reload" | "overwrite") => {
    setConflict(false);
    try {
      const latest = await adminApi.loadContent();
      if (mode === "reload") {
        commit(latest);
        toast.success("Carregámos a versão mais recente.");
      } else {
        await save(latest.revision);
      }
    } catch (caught) {
      if (caught instanceof ApiRequestError && caught.status === 401) onSessionExpired();
      else toast.error("Não foi possível carregar a versão mais recente.");
    }
  };

  const status = saving
    ? { text: "A guardar…", tone: "text-muted-foreground", icon: <Loader2 className="h-4 w-4 animate-spin" /> }
    : errorCount > 0
      ? { text: `${errorCount} ${errorCount === 1 ? "erro" : "erros"} a corrigir`, tone: "text-destructive", icon: <AlertTriangle className="h-4 w-4" /> }
      : dirty
        ? { text: "Alterações por guardar", tone: "text-amber-800 dark:text-amber-400", icon: <span className="h-2 w-2 rounded-full bg-amber-500" /> }
        : { text: "Tudo guardado", tone: "text-emerald-800 dark:text-emerald-400", icon: <Check className="h-4 w-4" /> };

  const Section = {
    geral: <GeneralSection />,
    sobre: <AboutEditor />,
    percurso: <JourneyEditor />,
    projetos: <ProjectsEditor />,
    contactos: <ContactEditor />,
    textos: <TextsEditor />,
    versoes: <BackupsEditor onSessionExpired={onSessionExpired} />,
  }[current.id];

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h1 className="text-base font-semibold leading-tight">Administração</h1>
            <p className="truncate text-xs text-muted-foreground">
              {email} · versão {base.revision === 0 ? "original" : base.revision}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span role="status" aria-live="polite" className={cn("inline-flex items-center gap-2 text-sm font-medium", status.tone)} data-testid="save-status">
              {status.icon}
              {status.text}
            </span>
            {dirty && !saving && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDiscard(true)}>
                <Undo2 className="mr-1.5 h-4 w-4" /> Descartar
              </Button>
            )}
            <Button type="button" onClick={() => void save()} disabled={!dirty || saving} data-testid="save-button">
              {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
              Guardar
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href="/" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1.5 h-4 w-4" /> Ver site
              </a>
            </Button>
            <ThemeToggle />
            <Button type="button" variant="ghost" size="sm" onClick={onLogout}>
              <LogOut className="mr-1.5 h-4 w-4" /> Sair
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Secções" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <ul className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
            {SECTIONS.map((section) => {
              const count = section.prefixes.reduce((total, prefix) => total + errorsUnder(prefix), 0);
              const Icon = section.icon;
              const isActive = section.id === active;
              return (
                <li key={section.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => go(section.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                      isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1 whitespace-nowrap">{section.label}</span>
                    {count > 0 && (
                      <span className="rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-semibold leading-none text-destructive-foreground" aria-label={`${count} erros`}>
                        {count}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <main className="min-w-0 space-y-6" id="conteudo">
          <div>
            <h2 className="text-2xl font-bold">{current.label}</h2>
            <p className="text-sm text-muted-foreground">{current.description}</p>
          </div>
          {Section}
        </main>
      </div>

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar alterações?</AlertDialogTitle>
            <AlertDialogDescription>Todas as alterações que ainda não guardaste vão ser perdidas.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar a editar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                reset();
                toast.success("Alterações descartadas.");
              }}
            >
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={conflict} onOpenChange={setConflict}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>O conteúdo mudou entretanto</AlertDialogTitle>
            <AlertDialogDescription>
              Alguém (ou outro separador teu) guardou uma versão mais recente. Podes carregar essa versão e perder as tuas alterações, ou guardar por cima e substituir a outra versão
              (fica no histórico).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void resolveConflict("reload")} className="bg-secondary text-secondary-foreground hover:bg-secondary/80">
              Carregar a mais recente
            </AlertDialogAction>
            <AlertDialogAction onClick={() => void resolveConflict("overwrite")}>Guardar por cima</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
