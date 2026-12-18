import { useId, useRef, useState } from "react";
import { FileText, ImagePlus, Loader2, Trash2, Upload, ArrowLeft, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ApiRequestError } from "@/lib/api";
import { adminApi, MAX_UPLOAD_MB } from "../adminApi";
import { useDraft } from "../state/draft";
import { FieldShell } from "./Field";
import { IconButton } from "./lists";

const MAX_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

/** Valida no browser para dar feedback imediato (o servidor valida sempre de novo). */
export const checkFile = (file: File, kind: "image" | "file"): string | null => {
  if (file.size === 0) return "O ficheiro está vazio.";
  if (file.size > MAX_BYTES) return `O ficheiro tem ${(file.size / 1024 / 1024).toFixed(1)} MB. O máximo é ${MAX_UPLOAD_MB} MB.`;
  const images = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  const allowed = kind === "image" ? images : [...images, "application/pdf"];
  if (!allowed.includes(file.type)) {
    return kind === "image" ? "Formato não suportado. Usa JPG, PNG, WebP ou GIF." : "Formato não suportado. Usa PDF, JPG, PNG, WebP ou GIF.";
  }
  return null;
};

const useUpload = (kind: "image" | "file") => {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const upload = async (file: File): Promise<string | null> => {
    const invalid = checkFile(file, kind);
    if (invalid) {
      setProblem(invalid);
      return null;
    }
    setBusy(true);
    setProblem(null);
    try {
      const result = await adminApi.upload(file);
      toast.success("Ficheiro carregado");
      return result.url;
    } catch (error) {
      setProblem(error instanceof ApiRequestError ? error.message : "Não foi possível carregar o ficheiro.");
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { upload, busy, problem, clearProblem: () => setProblem(null) };
};

const Preview = ({ src, alt, isPdf }: { src: string; alt: string; isPdf: boolean }) => {
  const [failed, setFailed] = useState(false);
  if (!src) return null;
  if (isPdf || /\.pdf($|\?)/i.test(src)) {
    return (
      <a href={src} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-primary underline-offset-4 hover:underline">
        <FileText className="h-4 w-4" /> Abrir ficheiro
      </a>
    );
  }
  if (failed) return <p className="text-xs text-muted-foreground">Não foi possível mostrar a pré-visualização.</p>;
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="h-28 w-auto max-w-full rounded-lg border border-border bg-muted/30 object-contain"
    />
  );
};

export const ImageField = ({
  path,
  label,
  hint,
  kind = "image",
  alt = "Pré-visualização",
}: {
  path: string;
  label: string;
  hint?: string;
  kind?: "image" | "file";
  alt?: string;
}) => {
  const { get, set, error } = useDraft();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const { upload, busy, problem, clearProblem } = useUpload(kind);
  const value = get<string | undefined>(path) ?? "";
  const message = error(path) ?? problem ?? undefined;

  return (
    <FieldShell
      id={id}
      label={label}
      hint={hint ?? `Cola um endereço ou carrega um ficheiro (máx. ${MAX_UPLOAD_MB} MB).`}
      error={message}
    >
      <div className="space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id={id}
            value={value}
            placeholder="/imagem.png ou https://…"
            onChange={(event) => {
              clearProblem();
              set(path, event.target.value);
            }}
            aria-invalid={Boolean(message)}
            autoComplete="off"
          />
          <input
            ref={input}
            type="file"
            hidden
            accept={kind === "image" ? "image/jpeg,image/png,image/webp,image/gif" : "application/pdf,image/jpeg,image/png,image/webp,image/gif"}
            aria-label={`Escolher ficheiro para ${label}`}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              const url = await upload(file);
              if (url) set(path, url);
            }}
          />
          <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()} className="shrink-0">
            {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />}
            {busy ? "A carregar…" : "Carregar"}
          </Button>
        </div>
        <Preview src={value} alt={alt} isPdf={kind === "file"} />
      </div>
    </FieldShell>
  );
};

export const GalleryField = ({ path, label, hint, max }: { path: string; label: string; hint?: string; max: number }) => {
  const { get, set, insert, remove, move, error } = useDraft();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const { upload, busy, problem } = useUpload("image");
  const items = get<string[] | undefined>(path) ?? [];
  const listError = error(path) ?? problem ?? undefined;

  const addFiles = async (files: FileList) => {
    let added = 0;
    for (const file of Array.from(files)) {
      if (items.length + added >= max) break;
      const url = await upload(file);
      if (url) {
        insert(path, url);
        added += 1;
      }
    }
  };

  return (
    <FieldShell id={id} label={label} hint={hint ?? "A primeira imagem é a que aparece ao abrir o projeto."} error={listError}>
      <div className="space-y-3">
        {items.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {items.map((url, index) => {
              const message = error(`${path}.${index}`);
              return (
                <li key={index} className={cn("rounded-lg border bg-background p-2 space-y-2", message ? "border-destructive" : "border-border")}>
                  <Preview src={url} alt={`${label} ${index + 1}`} isPdf={false} />
                  <Input
                    aria-label={`Endereço da imagem ${index + 1}`}
                    value={url}
                    onChange={(event) => set(`${path}.${index}`, event.target.value)}
                    aria-invalid={Boolean(message)}
                  />
                  {message && (
                    <p role="alert" className="text-xs font-medium text-destructive">
                      {message}
                    </p>
                  )}
                  <div className="flex justify-end gap-1">
                    <IconButton label={`Mover imagem ${index + 1} para trás`} disabled={index === 0} onClick={() => move(path, index, index - 1)}>
                      <ArrowLeft className="h-4 w-4" />
                    </IconButton>
                    <IconButton label={`Mover imagem ${index + 1} para a frente`} disabled={index === items.length - 1} onClick={() => move(path, index, index + 1)}>
                      <ArrowRight className="h-4 w-4" />
                    </IconButton>
                    <IconButton label={`Remover imagem ${index + 1}`} destructive onClick={() => remove(path, index)}>
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <input
          ref={input}
          type="file"
          hidden
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          aria-label={`Escolher imagens para ${label}`}
          onChange={async (event) => {
            const files = event.target.files;
            if (files && files.length > 0) await addFiles(files);
            event.target.value = "";
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={busy || items.length >= max} onClick={() => input.current?.click()}>
            {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-1.5 h-4 w-4" />}
            {busy ? "A carregar…" : "Carregar imagens"}
          </Button>
          <Button type="button" variant="ghost" disabled={items.length >= max} onClick={() => insert(path, "")}>
            Adicionar endereço
          </Button>
          <span className="self-center text-xs text-muted-foreground">
            {items.length}/{max}
          </span>
        </div>
      </div>
    </FieldShell>
  );
};
