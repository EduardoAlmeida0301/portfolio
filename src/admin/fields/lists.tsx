import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Copy, EyeOff, GripVertical, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { cn } from "@/lib/utils";
import { useDraft } from "../state/draft";
import { FieldShell } from "./Field";

/* -------------------------------------------------------------------------- */
/* Lista de textos (um por linha, ex.: parágrafos, destaques)                 */
/* -------------------------------------------------------------------------- */

export const StringListField = ({
  path,
  label,
  hint,
  addLabel = "Adicionar",
  itemLabel = "Item",
  max,
  rows = 3,
  single = false,
  placeholder,
}: {
  path: string;
  label: string;
  hint?: string;
  addLabel?: string;
  itemLabel?: string;
  max: number;
  rows?: number;
  /** Uma só linha por item (em vez de caixa de texto grande). */
  single?: boolean;
  placeholder?: string;
}) => {
  const { get, set, insert, remove, move, error } = useDraft();
  const groupId = useId();
  const items = get<string[] | undefined>(path) ?? [];
  const listError = error(path);

  return (
    <fieldset className="space-y-2" aria-describedby={hint ? `${groupId}-hint` : undefined}>
      <legend className="text-sm font-medium">{label}</legend>
      {hint && (
        <p id={`${groupId}-hint`} className="text-xs text-muted-foreground leading-relaxed">
          {hint}
        </p>
      )}
      {listError && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {listError}
        </p>
      )}
      <ul className="space-y-3">
        {items.map((value, index) => {
          const message = error(`${path}.${index}`);
          const id = `${groupId}-${index}`;
          return (
            <li key={index} className="flex gap-2 items-start">
              <div className="flex-1 space-y-1">
                <label htmlFor={id} className="sr-only">
                  {itemLabel} {index + 1}
                </label>
                {single ? (
                  <Input
                    id={id}
                    value={value}
                    placeholder={placeholder}
                    aria-invalid={Boolean(message)}
                    onChange={(event) => set(`${path}.${index}`, event.target.value)}
                  />
                ) : (
                  <Textarea
                    id={id}
                    value={value}
                    rows={rows}
                    placeholder={placeholder}
                    aria-invalid={Boolean(message)}
                    className="leading-relaxed"
                    onChange={(event) => set(`${path}.${index}`, event.target.value)}
                  />
                )}
                {(message || value.length > max * 0.8) && (
                  <p role={message ? "alert" : undefined} className={cn("text-xs", message ? "font-medium text-destructive" : "text-muted-foreground")}>
                    {message ?? `${value.length}/${max}`}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <IconButton label={`Subir ${itemLabel.toLowerCase()} ${index + 1}`} disabled={index === 0} onClick={() => move(path, index, index - 1)}>
                  <ArrowUp className="h-4 w-4" />
                </IconButton>
                <IconButton label={`Descer ${itemLabel.toLowerCase()} ${index + 1}`} disabled={index === items.length - 1} onClick={() => move(path, index, index + 1)}>
                  <ArrowDown className="h-4 w-4" />
                </IconButton>
                <IconButton label={`Remover ${itemLabel.toLowerCase()} ${index + 1}`} onClick={() => remove(path, index)} destructive>
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </div>
            </li>
          );
        })}
      </ul>
      <Button type="button" variant="outline" size="sm" onClick={() => insert(path, "")}>
        <Plus className="mr-1.5 h-4 w-4" />
        {addLabel}
      </Button>
    </fieldset>
  );
};

export const IconButton = ({
  label,
  onClick,
  disabled,
  destructive,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
  children: ReactNode;
}) => (
  <Button
    type="button"
    variant="ghost"
    size="icon"
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={onClick}
    className={cn("h-8 w-8", destructive && "text-destructive hover:text-destructive hover:bg-destructive/10")}
  >
    {children}
  </Button>
);

/* -------------------------------------------------------------------------- */
/* Etiquetas (competências, tecnologias): adicionar, remover e reordenar      */
/* -------------------------------------------------------------------------- */

export const ChipsField = ({
  path,
  label,
  hint,
  placeholder = "Escreve e prime Enter",
  max,
  itemMax,
}: {
  path: string;
  label: string;
  hint?: string;
  placeholder?: string;
  max: number;
  itemMax: number;
}) => {
  const { get, set, remove, move, error } = useDraft();
  const id = useId();
  const items = get<string[] | undefined>(path) ?? [];
  const [text, setText] = useState("");
  const dragFrom = useRef<number | null>(null);
  const listError = error(path);

  const add = (raw: string) => {
    const parts = raw
      .split(/[\n,;]/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const room = max - items.length;
    set(path, [...items, ...parts.slice(0, Math.max(room, 0))]);
    setText("");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add(text);
    } else if (event.key === "Backspace" && text === "" && items.length > 0) {
      remove(path, items.length - 1);
    }
  };

  const onChipKeyDown = (event: KeyboardEvent<HTMLElement>, index: number) => {
    if (event.altKey && event.key === "ArrowLeft") {
      event.preventDefault();
      move(path, index, index - 1);
    } else if (event.altKey && event.key === "ArrowRight") {
      event.preventDefault();
      move(path, index, index + 1);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove(path, index);
    }
  };

  return (
    <FieldShell id={id} label={label} hint={hint ?? "Arrasta para reordenar, ou usa Alt + setas no teclado."} error={listError} counter={{ length: items.length, max }}>
      <div className="rounded-lg border border-input bg-background p-2 space-y-2">
        {items.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label={label}>
            {items.map((item, index) => {
              const message = error(`${path}.${index}`);
              return (
                <li
                  key={`${item}-${index}`}
                  draggable
                  onDragStart={() => (dragFrom.current = index)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => {
                    if (dragFrom.current !== null) move(path, dragFrom.current, index);
                    dragFrom.current = null;
                  }}
                  className={cn(
                    "group inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm",
                    message ? "border-destructive bg-destructive/10 text-destructive" : "border-primary/30 bg-primary/10 text-foreground",
                  )}
                  title={message}
                >
                  <GripVertical className="h-3.5 w-3.5 cursor-grab text-muted-foreground" aria-hidden />
                  <span
                    tabIndex={0}
                    role="button"
                    aria-label={`${item}. Alt + setas para mover, Delete para remover.`}
                    onKeyDown={(event) => onChipKeyDown(event, index)}
                    className="rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {item}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remover ${item}`}
                    onClick={() => remove(path, index)}
                    className="rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex gap-2">
          <Input
            id={id}
            value={text}
            placeholder={items.length >= max ? "Limite atingido" : placeholder}
            disabled={items.length >= max}
            maxLength={itemMax}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            onBlur={() => add(text)}
            onPaste={(event) => {
              const pasted = event.clipboardData.getData("text");
              if (/[\n,;]/.test(pasted)) {
                event.preventDefault();
                add(pasted);
              }
            }}
            autoComplete="off"
          />
          <Button type="button" variant="outline" onClick={() => add(text)} disabled={text.trim() === "" || items.length >= max}>
            <Plus className="mr-1 h-4 w-4" />
            Adicionar
          </Button>
        </div>
      </div>
    </FieldShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Lista de itens complexos (projetos, percurso) com cartões expansíveis      */
/* -------------------------------------------------------------------------- */

interface ItemListProps {
  path: string;
  /** Texto principal do cartão. */
  title: (index: number) => string;
  subtitle?: (index: number) => string;
  hidden?: (index: number) => boolean;
  /** Cria um item novo (recebe os já existentes para evitar identificadores repetidos). */
  create: () => unknown;
  duplicate?: (index: number) => unknown;
  addLabel: string;
  noun: string;
  emptyText: string;
  max: number;
  render: (index: number) => ReactNode;
}

export const ItemList = ({ path, title, subtitle, hidden, create, duplicate, addLabel, noun, emptyText, max, render }: ItemListProps) => {
  const { get, insert, remove, move, errorsUnder } = useDraft();
  const count = (get<unknown[] | undefined>(path) ?? []).length;
  const [open, setOpen] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const baseId = useId();

  const handleMove = (from: number, to: number) => {
    move(path, from, to);
    if (open === from) setOpen(to);
    else if (open === to) setOpen(from);
  };

  return (
    <div className="space-y-3">
      {count === 0 && (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{emptyText}</p>
      )}

      <ul className="space-y-3">
        {Array.from({ length: count }, (_, index) => {
          const isOpen = open === index;
          const errors = errorsUnder(`${path}.${index}`);
          const panelId = `${baseId}-panel-${index}`;
          return (
            <li key={index} className={cn("rounded-xl border bg-card transition-colors", errors > 0 ? "border-destructive/60" : "border-border")}>
              <div className="flex flex-wrap items-center gap-2 p-2 pr-3">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpen(isOpen ? null : index)}
                  className="flex min-w-0 flex-1 basis-40 items-center gap-3 rounded-lg p-2 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{title(index) || `${noun} sem título`}</span>
                    {subtitle && <span className="block truncate text-xs text-muted-foreground">{subtitle(index)}</span>}
                  </span>
                  {hidden?.(index) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      <EyeOff className="h-3 w-3" /> Escondido
                    </span>
                  )}
                  {errors > 0 && (
                    <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-medium text-destructive">
                      {errors} {errors === 1 ? "erro" : "erros"}
                    </span>
                  )}
                </button>
                <div className="flex items-center">
                  <IconButton label={`Subir ${noun} ${index + 1}`} disabled={index === 0} onClick={() => handleMove(index, index - 1)}>
                    <ArrowUp className="h-4 w-4" />
                  </IconButton>
                  <IconButton label={`Descer ${noun} ${index + 1}`} disabled={index === count - 1} onClick={() => handleMove(index, index + 1)}>
                    <ArrowDown className="h-4 w-4" />
                  </IconButton>
                  {duplicate && (
                    <IconButton
                      label={`Duplicar ${noun} ${index + 1}`}
                      disabled={count >= max}
                      onClick={() => {
                        insert(path, duplicate(index), index + 1);
                        setOpen(index + 1);
                      }}
                    >
                      <Copy className="h-4 w-4" />
                    </IconButton>
                  )}
                  <IconButton label={`Apagar ${noun} ${index + 1}`} destructive onClick={() => setPendingDelete(index)}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </div>
              </div>
              {isOpen && (
                <div id={panelId} className="space-y-5 border-t border-border p-4 md:p-5">
                  {render(index)}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <Button
        type="button"
        variant="outline"
        disabled={count >= max}
        onClick={() => {
          insert(path, create());
          setOpen(count);
        }}
      >
        <Plus className="mr-1.5 h-4 w-4" />
        {addLabel}
      </Button>
      {count >= max && <p className="text-xs text-muted-foreground">Limite de {max} atingido.</p>}

      <AlertDialog open={pendingDelete !== null} onOpenChange={(value) => !value && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar {noun}?</AlertDialogTitle>
            <AlertDialogDescription>
              “{pendingDelete !== null ? title(pendingDelete) || `${noun} sem título` : ""}” vai ser removido do rascunho. Só desaparece do site quando guardares, e
              podes sempre restaurar uma versão anterior.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete === null) return;
                remove(path, pendingDelete);
                setOpen((current) => (current === null ? null : current === pendingDelete ? null : current > pendingDelete ? current - 1 : current));
                setPendingDelete(null);
              }}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
