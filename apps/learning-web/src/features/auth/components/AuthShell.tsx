import type { ReactNode } from "react";

type AuthShellProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
};

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div className="mx-auto grid min-h-screen w-full max-w-5xl place-items-center px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid w-full gap-5 rounded-md border border-border/70 bg-linear-to-br from-card via-card to-muted/50 p-5 shadow-sm sm:p-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="grid content-start gap-3">
          <span className="inline-flex w-fit rounded-md border border-primary/35 bg-primary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
            HSK Academy
          </span>
          <h1 className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
            {title}
          </h1>
          <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
            {subtitle}
          </p>
          <div className="mt-2 grid gap-2 rounded-md border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
            <strong className="font-bold text-foreground">
              Progress behavior
            </strong>
            <p>
              Guest mode tracks progress in local browser storage. Login enables
              secure cross-device sync and profile analytics.
            </p>
          </div>
        </section>

        <section className="rounded-md border border-border/80 bg-card p-4 shadow-sm sm:p-5">
          {children}
        </section>
      </div>
    </div>
  );
}
