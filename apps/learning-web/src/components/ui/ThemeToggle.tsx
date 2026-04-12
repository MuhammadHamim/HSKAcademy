import { Moon, Sun } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { gsap } from "gsap";
import { cn } from "@repo/utils";
import { useTheme } from "@/app/theme/useTheme";

type ThemeToggleProps = {
  className?: string;
};

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { setTheme, resolvedTheme } = useTheme();
  const iconRef = useRef<HTMLSpanElement | null>(null);

  const nextTheme = useMemo(
    () => (resolvedTheme === "dark" ? "light" : "dark"),
    [resolvedTheme],
  );

  const ThemeIcon = resolvedTheme === "dark" ? Moon : Sun;
  const nextThemeLabel = nextTheme === "dark" ? "dark" : "light";

  useEffect(() => {
    if (!iconRef.current) {
      return;
    }

    if (typeof window !== "undefined") {
      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (prefersReducedMotion) {
        return;
      }
    }

    gsap.fromTo(
      iconRef.current,
      {
        rotate: resolvedTheme === "dark" ? -52 : 52,
        y: 2,
        scale: 0.76,
        opacity: 0.45,
      },
      {
        rotate: 0,
        y: 0,
        scale: 1,
        opacity: 1,
        duration: 0.56,
        ease: "power3.out",
      },
    );
  }, [resolvedTheme]);

  return (
    <button
      type="button"
      aria-label={`Switch to ${nextThemeLabel} theme`}
      title={`Switch to ${nextThemeLabel} theme`}
      aria-pressed={resolvedTheme === "dark"}
      onClick={() => {
        setTheme(nextTheme);
      }}
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-md border border-input bg-background text-foreground shadow-sm transition-colors duration-200 hover:bg-accent",
        className,
      )}
    >
      <span ref={iconRef} className="inline-flex items-center justify-center">
        <ThemeIcon size={14} aria-hidden />
      </span>
    </button>
  );
}
