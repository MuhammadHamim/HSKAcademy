import { useLayoutEffect, useRef, type ReactNode } from "react";
import { gsap } from "gsap";
import { prefersReducedMotion } from "@/lib/motion";

type AuthShellProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
};

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const hero = heroRef.current;
    const panel = panelRef.current;

    if (!root) {
      return;
    }

    const context = gsap.context(() => {
      const targets = [hero, panel].filter(
        (element): element is HTMLElement => Boolean(element),
      );

      if (targets.length === 0) {
        return;
      }

      if (prefersReducedMotion()) {
        gsap.set(targets, {
          clearProps: "opacity,visibility,transform",
        });
        return;
      }

      gsap.killTweensOf(targets);
      gsap.set(targets, {
        clearProps: "opacity,visibility,transform",
      });

      const timeline = gsap.timeline({
        defaults: {
          ease: "power3.out",
        },
      });

      if (hero) {
        timeline.fromTo(
          hero,
          {
            autoAlpha: 0,
            x: -18,
            y: 7,
            scale: 0.996,
          },
          {
            autoAlpha: 1,
            x: 0,
            y: 0,
            scale: 1,
            duration: 0.46,
            clearProps: "transform,opacity,visibility",
          },
        );
      }

      if (panel) {
        timeline.fromTo(
          panel,
          {
            autoAlpha: 0,
            x: 18,
            y: 7,
            scale: 0.996,
          },
          {
            autoAlpha: 1,
            x: 0,
            y: 0,
            scale: 1,
            duration: 0.44,
            clearProps: "transform,opacity,visibility",
          },
          hero ? "-=0.32" : 0,
        );
      }
    }, root);

    return () => {
      context.revert();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="mx-auto grid min-h-screen w-full max-w-6xl place-items-center px-4 py-8 sm:px-6 lg:px-8"
    >
      <div className="grid w-full gap-5 rounded-md border border-border/70 bg-linear-to-br from-card via-card to-muted/50 p-5 shadow-sm sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(420px,520px)] xl:grid-cols-[minmax(0,1fr)_minmax(460px,560px)]">
        <section ref={heroRef} className="grid content-start gap-3">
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

        <section
          ref={panelRef}
          className="flex min-h-[18rem] flex-col justify-center rounded-md border border-border/80 bg-card p-4 shadow-sm sm:p-8"
        >
          {children}
        </section>
      </div>
    </div>
  );
}
