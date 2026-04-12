const REDUCE_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const DEFAULT_SCROLL_OFFSET_TOP_PX = 92;
const DEFAULT_SCROLL_MIN_DURATION_MS = 260;
const DEFAULT_SCROLL_MAX_DURATION_MS = 620;
const SCROLLABLE_OVERFLOW_VALUES = new Set(["auto", "scroll", "overlay"]);

let activeWindowScrollAnimationFrame: number | null = null;
const activeElementScrollAnimationFrames = new WeakMap<HTMLElement, number>();

type ScrollContainer = Window | HTMLElement;

type SmoothScrollToElementOptions = {
  offsetTop?: number;
  minDurationMs?: number;
  maxDurationMs?: number;
};

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") {
    return true;
  }

  return window.matchMedia(REDUCE_MOTION_QUERY).matches;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function easeOutCubic(progress: number): number {
  return 1 - (1 - progress) ** 3;
}

function isWindowContainer(container: ScrollContainer): container is Window {
  return container === window;
}

function isScrollableContainer(element: HTMLElement): boolean {
  const styles = window.getComputedStyle(element);
  const overflowY = styles.overflowY;
  const overflow = styles.overflow;
  const canScrollY =
    SCROLLABLE_OVERFLOW_VALUES.has(overflowY) ||
    SCROLLABLE_OVERFLOW_VALUES.has(overflow);

  return canScrollY && element.scrollHeight > element.clientHeight;
}

function getNearestScrollableContainer(
  target: HTMLElement,
): HTMLElement | null {
  let current: HTMLElement | null = target.parentElement;

  while (current) {
    if (isScrollableContainer(current)) {
      return current;
    }
    current = current.parentElement;
  }

  return null;
}

function getContainerMaxScrollTop(container: ScrollContainer): number {
  if (isWindowContainer(container)) {
    const root = document.documentElement;
    const body = document.body;
    const scrollHeight = Math.max(root.scrollHeight, body.scrollHeight);
    return Math.max(0, scrollHeight - window.innerHeight);
  }

  return Math.max(0, container.scrollHeight - container.clientHeight);
}

function getContainerScrollTop(container: ScrollContainer): number {
  if (isWindowContainer(container)) {
    return Math.max(
      0,
      window.scrollY,
      window.pageYOffset,
      document.documentElement.scrollTop,
    );
  }

  return Math.max(0, container.scrollTop);
}

function setContainerScrollTop(container: ScrollContainer, top: number): void {
  if (isWindowContainer(container)) {
    window.scrollTo({
      top,
      behavior: "auto",
    });
    return;
  }

  container.scrollTop = top;
}

function cancelActiveScrollAnimation(container: ScrollContainer): void {
  if (typeof window === "undefined") {
    return;
  }

  if (isWindowContainer(container)) {
    if (activeWindowScrollAnimationFrame === null) {
      return;
    }

    window.cancelAnimationFrame(activeWindowScrollAnimationFrame);
    activeWindowScrollAnimationFrame = null;
    return;
  }

  const activeFrame = activeElementScrollAnimationFrames.get(container);
  if (typeof activeFrame !== "number") {
    return;
  }

  window.cancelAnimationFrame(activeFrame);
  activeElementScrollAnimationFrames.delete(container);
}

function setActiveScrollAnimationFrame(
  container: ScrollContainer,
  frame: number,
): void {
  if (isWindowContainer(container)) {
    activeWindowScrollAnimationFrame = frame;
    return;
  }

  activeElementScrollAnimationFrames.set(container, frame);
}

function clearActiveScrollAnimationFrame(container: ScrollContainer): void {
  if (isWindowContainer(container)) {
    activeWindowScrollAnimationFrame = null;
    return;
  }

  activeElementScrollAnimationFrames.delete(container);
}

function getTargetScrollTop(
  container: ScrollContainer,
  target: HTMLElement,
  offsetTop: number,
): number {
  const safeOffsetTop = Math.max(offsetTop, 0);
  const currentScrollTop = getContainerScrollTop(container);

  if (isWindowContainer(container)) {
    const targetTop =
      currentScrollTop + target.getBoundingClientRect().top - safeOffsetTop;
    return clamp(targetTop, 0, getContainerMaxScrollTop(container));
  }

  const targetRect = target.getBoundingClientRect();
  const containerRect = container.getBoundingClientRect();
  const targetTop =
    currentScrollTop + (targetRect.top - containerRect.top) - safeOffsetTop;

  return clamp(targetTop, 0, getContainerMaxScrollTop(container));
}

export function smoothScrollToElement(
  target: HTMLElement | null,
  options: SmoothScrollToElementOptions = {},
): void {
  if (!target || typeof window === "undefined") {
    return;
  }

  const offsetTop = options.offsetTop ?? DEFAULT_SCROLL_OFFSET_TOP_PX;
  const minDurationMs = options.minDurationMs ?? DEFAULT_SCROLL_MIN_DURATION_MS;
  const maxDurationMs = options.maxDurationMs ?? DEFAULT_SCROLL_MAX_DURATION_MS;

  const container = getNearestScrollableContainer(target) ?? window;
  const startScrollTop = getContainerScrollTop(container);
  const targetScrollTop = getTargetScrollTop(container, target, offsetTop);
  const distance = targetScrollTop - startScrollTop;

  if (Math.abs(distance) < 2) {
    return;
  }

  if (prefersReducedMotion()) {
    setContainerScrollTop(container, targetScrollTop);
    return;
  }

  cancelActiveScrollAnimation(container);

  const durationMs = clamp(
    Math.abs(distance) * 0.42,
    minDurationMs,
    maxDurationMs,
  );
  const startY = startScrollTop;
  const startTime = window.performance.now();

  const animate = (timestamp: number) => {
    const elapsed = timestamp - startTime;
    const progress = clamp(elapsed / durationMs, 0, 1);
    const easedProgress = easeOutCubic(progress);

    setContainerScrollTop(container, startY + distance * easedProgress);

    if (progress < 1) {
      const nextFrame = window.requestAnimationFrame(animate);
      setActiveScrollAnimationFrame(container, nextFrame);
      return;
    }

    clearActiveScrollAnimationFrame(container);
  };

  const initialFrame = window.requestAnimationFrame(animate);
  setActiveScrollAnimationFrame(container, initialFrame);
}
