import { useEffect, useRef, useState } from "react";

type UseInViewportOptions = {
  root?: Element | Document | null;
  rootMargin?: string;
  threshold?: number | number[];
  once?: boolean;
};

export function useInViewport<TElement extends Element>(
  options?: UseInViewportOptions,
) {
  const targetRef = useRef<TElement | null>(null);
  const [inViewport, setInViewport] = useState(false);

  useEffect(() => {
    const element = targetRef.current;
    if (!element) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) {
          return;
        }

        if (entry.isIntersecting) {
          setInViewport(true);

          if (options?.once) {
            observer.disconnect();
          }
          return;
        }

        if (!options?.once) {
          setInViewport(false);
        }
      },
      {
        root: options?.root ?? null,
        rootMargin: options?.rootMargin ?? "0px",
        threshold: options?.threshold ?? 0,
      },
    );

    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, [options?.once, options?.root, options?.rootMargin, options?.threshold]);

  return {
    ref: targetRef,
    inViewport,
  };
}
