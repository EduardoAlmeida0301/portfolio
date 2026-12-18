import { useEffect, useMemo, useState } from "react";
import { History, Loader2, Minus, Plus } from "lucide-react";
import type { SiteContent } from "@shared/content";
import { ApiRequestError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { adminApi, type HistoryVersion } from "../adminApi";
import { diffContent, SECTION_ORDER, type Change } from "../lib/diff";

const clip = (value: string, max = 600) => (value.length > max ? `${value.slice(0, max)}…` : value);

const Value = ({ label, tone, children }: { label: string; tone: "old" | "new"; children: string }) => (
  <div className={tone === "old" ? "rounded-lg border border-red-500/30 bg-red-500/10 p-3" : "rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3"}>
    <p className={`mb-1 text-[11px] font-semibold uppercase tracking-wide ${tone === "old" ? "text-red-900 dark:text-red-200" : "text-emerald-900 dark:text-emerald-200"}`}>{label}</p>
    <p className="whitespace-pre-wrap break-words text-sm">{clip(children)}</p>
  </div>
);

const ChangeCard = ({ change, revision }: { change: Change; revision: number }) => {
  const title = change.where ? `${change.where} · ${change.field}` : change.field;
  return (
    <li className="space-y-2 rounded-xl border border-border bg-card p-4" data-testid="diff-change">
      <p className="text-sm font-semibold">{title}</p>

      {change.kind === "added" && change.before === undefined && <p className="text-sm text-muted-foreground">Não existia na versão {revision}; foi adicionado depois.</p>}
      {change.kind === "removed" && change.before === undefined && <p className="text-sm text-muted-foreground">Existia na versão {revision}; foi removido depois.</p>}
      {change.kind === "reordered" && <p className="text-sm text-muted-foreground">A ordem mudou.</p>}

      {(change.kind === "changed" || ((change.kind === "added" || change.kind === "removed") && change.before !== undefined)) && (
        <div className="grid gap-2 md:grid-cols-2">
          <Value label={`Versão ${revision}`} tone="old">
            {change.before ?? ""}
          </Value>
          <Value label="Atual" tone="new">
            {change.after ?? ""}
          </Value>
        </div>
      )}

      {change.kind === "list" && (
        <div className="space-y-1.5">
          {change.removedItems?.map((item) => (
            <p key={`r-${item}`} className="flex items-start gap-2 break-words text-sm text-red-700 dark:text-red-300">
              <Minus className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> <span><span className="sr-only">Só na versão {revision}: </span>{clip(item, 200)}</span>
            </p>
          ))}
          {change.addedItems?.map((item) => (
            <p key={`a-${item}`} className="flex items-start gap-2 break-words text-sm text-emerald-800 dark:text-emerald-300">
              <Plus className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> <span><span className="sr-only">Só na atual: </span>{clip(item, 200)}</span>
            </p>
          ))}
        </div>
      )}
    </li>
  );
};

interface VersionDiffProps {
  version: HistoryVersion | null;
  current: SiteContent;
  currentRevision: number;
  canRestore: boolean;
  onClose: () => void;
  onRestore: (version: HistoryVersion) => void;
  onSessionExpired: () => void;
}

export const VersionDiff = ({ version, current, currentRevision, canRestore, onClose, onRestore, onSessionExpired }: VersionDiffProps) => {
  const [content, setContent] = useState<unknown>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setContent(undefined);
    setError(null);
    if (!version) return;
    let cancelled = false;
    adminApi
      .historyVersion(version.id)
      .then((result) => !cancelled && setContent(result.version.content))
      .catch((caught) => {
        if (cancelled) return;
        if (caught instanceof ApiRequestError && caught.status === 401) onSessionExpired();
        else setError("Não foi possível carregar essa versão.");
      });
    return () => {
      cancelled = true;
    };
  }, [version, onSessionExpired]);

  const changes = useMemo(() => (content === undefined ? null : diffContent(content, current)), [content, current]);
  const groups = useMemo(() => {
    const map = new Map<string, Change[]>();
    for (const change of changes ?? []) map.set(change.section, [...(map.get(change.section) ?? []), change]);
    return SECTION_ORDER.filter((section) => map.has(section)).map((section) => ({ section, items: map.get(section)! }));
  }, [changes]);

  return (
    <Dialog open={version !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-hidden p-0">
        <div className="flex max-h-[90vh] flex-col">
          <DialogHeader className="border-b border-border p-6 pb-4">
            <DialogTitle>{version ? `Versão ${version.revision} comparada com a atual (versão ${currentRevision})` : ""}</DialogTitle>
            <DialogDescription>
              {changes === null
                ? "A comparar…"
                : changes.length === 0
                  ? "Esta versão é igual à atual."
                  : `${changes.length} ${changes.length === 1 ? "diferença" : "diferenças"}. Mostramos o que tinha a versão ${version?.revision} e o que tem agora.`}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-6 overflow-y-auto p-6" data-testid="diff-body">
            {changes === null && !error && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> A carregar…
              </p>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {version &&
              groups.map(({ section, items }) => (
                <section key={section} aria-label={section} className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-widest text-primary">{section}</h3>
                  <ul className="space-y-3">
                    {items.map((change, index) => (
                      <ChangeCard key={`${change.where}-${change.field}-${index}`} change={change} revision={version.revision} />
                    ))}
                  </ul>
                </section>
              ))}
          </div>

          <DialogFooter className="border-t border-border p-4 sm:justify-between">
            <Button type="button" variant="ghost" onClick={onClose}>
              Fechar
            </Button>
            {version && (
              <Button type="button" disabled={!canRestore} onClick={() => onRestore(version)}>
                <History className="mr-1.5 h-4 w-4" /> Restaurar esta versão
              </Button>
            )}
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
};
