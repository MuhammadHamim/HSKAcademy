import { Moon, Sun } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { gsap } from "gsap";
import { cn } from "@repo/utils";
import { useTheme } from "@/app/theme/useTheme";
import { prefersReducedMotion } from "@/lib/motion";

type ThemeToggleProps = {
  className?: string;
};

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { setTheme, resolvedTheme } = useTheme();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const iconRef = useRef<HTMLSpanElement | null>(null);

  const nextTheme = useMemo(
    () => (resolvedTheme === "dark" ? "light" : "dark"),
    [resolvedTheme],
  );

  const ThemeIcon = resolvedTheme === "dark" ? Moon : Sun;
  const nextThemeLabel = nextTheme === "dark" ? "dark" : "light";

  useEffect(() => {
    if (!iconRef.current || !buttonRef.current || prefersReducedMotion()) {
      return;
    }

    const pulseShadowStart =
      resolvedTheme === "dark"
        ? "0 0 0 0 rgba(59,130,246,0.44)"
        : "0 0 0 0 rgba(251,191,36,0.48)";

    gsap.killTweensOf([buttonRef.current, iconRef.current]);

    const timeline = gsap.timeline({
      defaults: {
        ease: "power3.out",
      },
    });

    timeline.fromTo(
      buttonRef.current,
      {
        scale: 0.92,
        rotate: resolvedTheme === "dark" ? -3 : 3,
        boxShadow: pulseShadowStart,
      },
      {
        scale: 1,
        rotate: 0,
        boxShadow: "0 0 0 14px rgba(0,0,0,0)",
        duration: 0.52,
      },
    );

    timeline.fromTo(
      iconRef.current,
      {
        x: resolvedTheme === "dark" ? -8 : 8,
        rotate: resolvedTheme === "dark" ? -62 : 62,
        y: 2,
        scale: 0.72,
        opacity: 0.45,
      },
      {
        x: 0,
        rotate: 0,
        y: 0,
        scale: 1,
        opacity: 1,
        duration: 0.56,
        ease: "power3.out",
      },
      0.02,
    );

    return () => {
      timeline.kill();
    };
  }, [resolvedTheme]);

  const syncTransitionOriginToToggle = () => {
    if (!buttonRef.current || typeof window === "undefined") {
      return;
    }

    const bounds = buttonRef.current.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const root = document.documentElement;

    root.style.setProperty("--theme-transition-x", `${centerX}px`);
    root.style.setProperty("--theme-transition-y", `${centerY}px`);
  };

  const handleClick = () => {
    syncTransitionOriginToToggle();

    if (!prefersReducedMotion() && buttonRef.current) {
      gsap.fromTo(
        buttonRef.current,
        {
          scale: 0.9,
        },
        {
          scale: 1,
          duration: 0.34,
          ease: "back.out(1.8)",
        },
      );
    }

    setTheme(nextTheme);
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={`Switch to ${nextThemeLabel} theme`}
      title={`Switch to ${nextThemeLabel} theme`}
      aria-pressed={resolvedTheme === "dark"}
      onClick={handleClick}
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
