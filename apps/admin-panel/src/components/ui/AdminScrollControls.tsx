import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";

type ScrollState = {
  canScroll: boolean;
  atTop: boolean;
  atBottom: boolean;
};

function getScrollState(element: HTMLElement | null): ScrollState {
  if (!element) return { canScroll: false, atTop: true, atBottom: true };
  const maxScrollTop = Math.max(0, element.scrollHeight - element.clientHeight);
  return {
    canScroll: maxScrollTop > 8,
    atTop: element.scrollTop <= 8,
    atBottom: element.scrollTop >= maxScrollTop - 8,
  };
}

export function AdminScrollControls() {
  const [scrollState, setScrollState] = useState<ScrollState>(() =>
    getScrollState(null),
  );

  useEffect(() => {
    const container = document.querySelector<HTMLElement>(
      "[data-admin-scroll-container]",
    );
    if (!container) return;

    const updateScrollState = () => {
      setScrollState(getScrollState(container));
    };
    updateScrollState();
    container.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(container);
    if (container.firstElementChild) {
      resizeObserver.observe(container.firstElementChild);
    }

    return () => {
      container.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
      resizeObserver.disconnect();
    };
  }, []);

  if (!scrollState.canScroll) return null;

  const scrollTo = (top: number) => {
    const container = document.querySelector<HTMLElement>(
      "[data-admin-scroll-container]",
    );
    container?.scrollTo({
      top,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  const container = document.querySelector<HTMLElement>(
    "[data-admin-scroll-container]",
  );
  const maxScrollTop = container
    ? Math.max(0, container.scrollHeight - container.clientHeight)
    : 0;

  return (
    <div className="fixed bottom-6 right-4 z-40 grid gap-2" aria-label="Page scroll controls">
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
