import type { ReactNode } from "react";

type AdminAuthShellProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
  actions?: ReactNode;
};

export function AdminAuthShell({
  title,
  subtitle,
  children,
  actions,
}: AdminAuthShellProps) {
  return (
    <div className="w-full max-w-md rounded-md border border-border/60 bg-card p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black tracking-tight text-foreground">
            {title}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}
