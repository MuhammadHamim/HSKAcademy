import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";

function getScrollState() {
  if (typeof window === "undefined") {
    return { canScroll: false, atTop: true, atBottom: true };
  }

  const maxScrollTop = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );
  const scrollTop = window.scrollY;

  return {
    canScroll: maxScrollTop > 8,
    atTop: scrollTop <= 8,
    atBottom: scrollTop >= maxScrollTop - 8,
  };
}

export function ScrollControls() {
  const [scrollState, setScrollState] = useState(getScrollState);

  useEffect(() => {
    const updateScrollState = () => {
      setScrollState(getScrollState());
    };

    updateScrollState();
    window.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(document.body);

    return () => {
      window.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
      resizeObserver.disconnect();
    };
  }, []);

  if (!scrollState.canScroll) {
    return null;
  }

  const scrollTo = (top: number) => {
    window.scrollTo({
      top,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  const maxScrollTop = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );

  return (
    <div
      className="fixed right-4 bottom-24 z-40 grid gap-2 lg:bottom-6"
      aria-label="Page scroll controls"
    >
      <button
        type="button"
        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card/95 text-foreground shadow-md transition hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
        onClick={() => scrollTo(0)}
        disabled={scrollState.atTop}
        aria-label="Scroll to top"
        title="Scroll to top"
      >
        <ArrowUp size={16} aria-hidden />
      </button>
      <button
        type="button"
        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card/95 text-foreground shadow-md transition hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
        onClick={() => scrollTo(maxScrollTop)}
        disabled={scrollState.atBottom}
        aria-label="Scroll to bottom"
        title="Scroll to bottom"
      >
        <ArrowDown size={16} aria-hidden />
      </button>
    </div>
  );
}
