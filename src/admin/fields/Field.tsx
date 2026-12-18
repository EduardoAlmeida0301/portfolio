import { useId, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useDraft } from "../state/draft";

interface ShellProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  counter?: { length: number; max: number };
  className?: string;
  children: ReactNode;
}

/** Etiqueta + campo + ajuda + erro, com as ligações de acessibilidade certas. */
export const FieldShell = ({ id, label, hint, error, counter, className, children }: ShellProps) => (
  <div className={cn("space-y-1.5", className)}>
    <div className="flex items-baseline justify-between gap-3">
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
      </Label>
      {counter && counter.length > counter.max * 0.8 && (
        <span
          className={cn("text-xs tabular-nums", counter.length > counter.max ? "text-destructive" : "text-muted-foreground")}
          aria-live="polite"
        >
          {counter.length}/{counter.max}
        </span>
      )}
    </div>
    {children}
    {hint && !error && (
      <p id={`${id}-hint`} className="text-xs text-muted-foreground leading-relaxed">
        {hint}
      </p>
    )}
    {error && (
      <p id={`${id}-error`} role="alert" className="text-xs font-medium text-destructive">
        {error}
      </p>
    )}
  </div>
);

interface BaseProps {
  path: string;
  label: string;
  hint?: string;
  max?: number;
  className?: string;
}

const describedBy = (id: string, hint?: string, error?: string) =>
  error ? `${id}-error` : hint ? `${id}-hint` : undefined;

export const TextField = ({
  path,
  label,
  hint,
  max,
  className,
  placeholder,
  type = "text",
}: BaseProps & { placeholder?: string; type?: "text" | "url" | "email" }) => {
  const { get, set, error } = useDraft();
  const id = useId();
  const value = get<string | undefined>(path) ?? "";
  const message = error(path);
  return (
    <FieldShell id={id} label={label} hint={hint} error={message} counter={max ? { length: value.length, max } : undefined} className={className}>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => set(path, event.target.value)}
        aria-invalid={Boolean(message)}
        aria-describedby={describedBy(id, hint, message)}
        autoComplete="off"
        spellCheck
      />
    </FieldShell>
  );
};

export const TextAreaField = ({
  path,
  label,
  hint,
  max,
  className,
  rows = 4,
}: BaseProps & { rows?: number }) => {
  const { get, set, error } = useDraft();
  const id = useId();
  const value = get<string | undefined>(path) ?? "";
  const message = error(path);
  return (
    <FieldShell id={id} label={label} hint={hint} error={message} counter={max ? { length: value.length, max } : undefined} className={className}>
      <Textarea
        id={id}
        value={value}
        rows={rows}
        onChange={(event) => set(path, event.target.value)}
        aria-invalid={Boolean(message)}
        aria-describedby={describedBy(id, hint, message)}
        className="leading-relaxed"
      />
    </FieldShell>
  );
};

export const SelectField = ({
  path,
  label,
  hint,
  className,
  options,
}: BaseProps & { options: { value: string; label: string }[] }) => {
  const { get, set, error } = useDraft();
  const id = useId();
  const message = error(path);
  return (
    <FieldShell id={id} label={label} hint={hint} error={message} className={className}>
      <Select value={get<string>(path)} onValueChange={(value) => set(path, value)}>
        <SelectTrigger id={id} aria-invalid={Boolean(message)}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  );
};

/** Interruptor. Com `invert`, o valor guardado é o contrário do mostrado (ex.: hidden ⇄ "Visível"). */
export const SwitchField = ({
  path,
  label,
  hint,
  invert = false,
  className,
}: BaseProps & { invert?: boolean }) => {
  const { get, set } = useDraft();
  const id = useId();
  const stored = Boolean(get<boolean | undefined>(path));
  const checked = invert ? !stored : stored;
  return (
    <div className={cn("flex items-start justify-between gap-4 rounded-lg border border-border bg-background/50 p-3", className)}>
      <div className="space-y-0.5">
        <Label htmlFor={id} className="text-sm font-medium cursor-pointer">
          {label}
        </Label>
        {hint && <p className="text-xs text-muted-foreground leading-relaxed">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={(value) => set(path, invert ? !value : value)} />
    </div>
  );
};
