import type { ReactNode } from "react";

/** Bloco visual de uma secção do painel: título, explicação e conteúdo. */
export const Panel = ({ title, description, children }: { title: string; description?: string; children: ReactNode }) => (
  <section className="rounded-2xl border border-border bg-card p-5 md:p-6 space-y-5">
    <header className="space-y-1">
      <h3 className="text-lg font-semibold">{title}</h3>
      {description && <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>}
    </header>
    {children}
  </section>
);

export const Grid = ({ children, cols = 2 }: { children: ReactNode; cols?: 1 | 2 | 3 }) => (
  <div className={cols === 1 ? "grid gap-4" : cols === 2 ? "grid gap-4 md:grid-cols-2" : "grid gap-4 md:grid-cols-3"}>{children}</div>
);
