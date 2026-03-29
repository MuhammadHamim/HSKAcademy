import type { ReactNode } from "react";
import { cn } from "@repo/utils";

type PageScaffoldProps = {
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
};

export function PageScaffold({
  title,
  description,
  actions,
  children,
}: PageScaffoldProps) {
  return (
    <section className="space-y-6">
      <header className="admin-card flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <h2 className="text-xl font-black tracking-tight text-foreground sm:text-2xl">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {actions ? (
          <div className="flex w-full flex-wrap items-center justify-start gap-3 md:w-auto md:justify-end">
            {actions}
          </div>
        ) : null}
      </header>
      {children}
    </section>
  );
}

type AdminCardProps = {
  children: ReactNode;
  className?: string;
};

export function AdminCard({ children, className }: AdminCardProps) {
  return <div className={cn("admin-card", className)}>{children}</div>;
}
