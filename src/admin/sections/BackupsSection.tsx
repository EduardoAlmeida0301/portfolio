import { useEffect, useRef, useState } from "react";
import { Download, Eye, FileText, History, Loader2, RotateCcw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { siteContentSchema, stripComments } from "@shared/content";
import { EXPORT_INTRO, withComments } from "@shared/comments";
import importTemplate from "../../../docs/modelo-importacao.json?raw";
import { defaultContent } from "@shared/defaultContent";
import { ApiRequestError } from "@/lib/api";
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
import { adminApi, type HistoryVersion } from "../adminApi";
import { useDraft } from "../state/draft";
import { Panel } from "./Panel";
import { VersionDiff } from "./VersionDiff";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("pt-PT", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

type Confirm = { kind: "restore"; version: HistoryVersion } | { kind: "delete"; version: HistoryVersion } | { kind: "defaults" } | null;

export const BackupsEditor = ({ onSessionExpired }: { onSessionExpired: () => void }) => {
  const { draft, base, dirty, replace, commit } = useDraft();
  const [versions, setVersions] = useState<HistoryVersion[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [comparing, setComparing] = useState<HistoryVersion | null>(null);
  const [importProblems, setImportProblems] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    setVersions(null);
    adminApi
      .history()
      .then((result) => !cancelled && setVersions(result.versions))
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof ApiRequestError && error.status === 401) onSessionExpired();
        else setLoadError("Não foi possível carregar as versões.");
      });
    return () => {
      cancelled = true;
    };
  }, [base.revision, onSessionExpired]);

  const restore = async (version: HistoryVersion) => {
    setBusy(true);
    try {
      commit(await adminApi.restore(version.id, base.revision));
      setComparing(null);
      toast.success(`Versão ${version.revision} restaurada.`);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) onSessionExpired();
      else toast.error(error instanceof ApiRequestError ? error.message : "Não foi possível restaurar.");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const removeVersion = async (version: HistoryVersion) => {
    setBusy(true);
    try {
      await adminApi.deleteVersion(version.id);
      setVersions((current) => current?.filter((item) => item.id !== version.id) ?? current);
      toast.success(`Versão ${version.revision} apagada.`);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) onSessionExpired();
      else if (error instanceof ApiRequestError && error.status === 404) {
        setVersions((current) => current?.filter((item) => item.id !== version.id) ?? current);
        toast.error("Essa versão já não existe.");
      } else toast.error(error instanceof ApiRequestError ? error.message : "Não foi possível apagar.");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const exportJson = () => {
    const parsed = siteContentSchema.safeParse(draft);
    const blob = new Blob([JSON.stringify(withComments(parsed.success ? parsed.data : draft, JSON.parse(importTemplate), EXPORT_INTRO), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `portfolio-conteudo-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([importTemplate], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-importacao.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const importJson = async (file: File) => {
    setImportProblems([]);
    if (file.size > 512 * 1024) {
      setImportProblems(["O ficheiro é demasiado grande (máx. 512 KB)."]);
      return;
    }
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      setImportProblems(["O ficheiro não é um JSON válido."]);
      return;
    }
    const result = siteContentSchema.safeParse(stripComments(data));
    if (!result.success) {
      setImportProblems(result.error.issues.slice(0, 6).map((issue) => `${issue.path.join(".") || "(raiz)"}: ${issue.message}`));
      return;
    }
    replace(result.data);
    toast.success("Importado para o rascunho. Revê e carrega em Guardar: o que está no site fica guardado como versão anterior.");
  };

  return (
    <div className="space-y-6">
      <Panel title="Versões anteriores" description="Guardamos automaticamente as últimas 30 versões. Podes ver o que mudou em cada uma e, se quiseres, voltar a ela: a versão escolhida passa a ser a atual e a que estava atual fica guardada aqui. Só se apagam versões quando tu o decides.">
        {dirty && (
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            Tens alterações por guardar. Guarda ou descarta-as antes de restaurar uma versão.
          </p>
        )}
        {versions === null && !loadError && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> A carregar…
          </p>
        )}
        {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
        {versions?.length === 0 && <p className="text-sm text-muted-foreground">Ainda não há versões anteriores. Aparecem depois da segunda vez que guardares.</p>}
        {versions && (
          <ul className="divide-y divide-border rounded-xl border border-border" data-testid="version-list">
            <li className="flex items-center justify-between gap-3 bg-primary/5 p-3" data-testid="current-version">
              <div className="min-w-0">
                <p className="font-medium">Versão {base.revision} <span className="ml-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">Atual</span></p>
                <p className="truncate text-xs text-muted-foreground">{base.updatedAt ? formatDate(base.updatedAt) : "Conteúdo original, ainda sem alterações guardadas"}</p>
              </div>
            </li>
            {versions.map((version) => (
              <li key={version.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-medium">Versão {version.revision}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDate(version.saved_at)}
                    {version.saved_by ? ` · ${version.saved_by}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setComparing(version)} aria-label={`Ver o que mudou desde a versão ${version.revision}`}>
                    <Eye className="mr-1.5 h-4 w-4" /> Ver diferenças
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={dirty || busy} onClick={() => setConfirm({ kind: "restore", version })}>
                    <History className="mr-1.5 h-4 w-4" /> Restaurar
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setConfirm({ kind: "delete", version })} aria-label={`Apagar a versão ${version.revision}`}>
                    <Trash2 className="mr-1.5 h-4 w-4" /> Apagar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Exportar e importar" description="Exporta uma cópia de todo o conteúdo atual num ficheiro com cada campo explicado (para guardares ou editares), ou carrega um ficheiro para o rascunho. Importar não altera o site: só quando carregares em Guardar, e nessa altura o que estava no site fica guardado como versão anterior.">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={exportJson}>
            <Download className="mr-1.5 h-4 w-4" /> Exportar (JSON)
          </Button>
          <input
            ref={fileInput}
            type="file"
            hidden
            accept="application/json,.json"
            aria-label="Escolher ficheiro JSON para importar"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) await importJson(file);
            }}
          />
          <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
            <Upload className="mr-1.5 h-4 w-4" /> Importar (JSON)
          </Button>
          <Button type="button" variant="ghost" onClick={downloadTemplate}>
            <FileText className="mr-1.5 h-4 w-4" /> Descarregar modelo explicado
          </Button>
        </div>
        {importProblems.length > 0 && (
          <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <p className="font-medium text-destructive">Não foi possível importar:</p>
            <ul className="mt-1 list-disc pl-5 text-destructive">
              {importProblems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </div>
        )}
      </Panel>

      <Panel title="Repor conteúdo original" description="Volta ao texto que o site tinha de origem. Fica no rascunho até carregares em Guardar.">
        <Button type="button" variant="outline" onClick={() => setConfirm({ kind: "defaults" })}>
          <RotateCcw className="mr-1.5 h-4 w-4" /> Repor conteúdo original
        </Button>
      </Panel>

      <VersionDiff
        version={comparing}
        current={draft}
        currentRevision={base.revision}
        canRestore={!dirty && !busy}
        onClose={() => setComparing(null)}
        onRestore={(version) => setConfirm({ kind: "restore", version })}
        onSessionExpired={onSessionExpired}
      />

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.kind === "restore" ? `Restaurar a versão ${confirm.version.revision}?` : confirm?.kind === "delete" ? `Apagar a versão ${confirm.version.revision}?` : "Repor o conteúdo original?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "restore"
                ? `O site passa imediatamente a mostrar essa versão, que passa a ser a atual. A versão ${base.revision}, que está atual agora, fica guardada no histórico e nenhuma outra versão é apagada.`
                : confirm?.kind === "delete"
                  ? "Esta versão é apagada do histórico e não se pode recuperar. O site não é afetado."
                : "O rascunho é substituído pelo conteúdo original. Só muda o site quando carregares em Guardar."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirm?.kind === "restore") void restore(confirm.version);
                else if (confirm?.kind === "delete") void removeVersion(confirm.version);
                else {
                  replace(structuredClone(defaultContent));
                  setConfirm(null);
                  toast.success("Conteúdo original no rascunho. Carrega em Guardar para aplicar.");
                }
              }}
            >
              {confirm?.kind === "restore" ? "Restaurar" : confirm?.kind === "delete" ? "Apagar" : "Repor"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
