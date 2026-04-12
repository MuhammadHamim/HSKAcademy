import { useMemo } from "react";
import { cn } from "@repo/utils";

type RichTextContentProps = {
  html?: string;
  className?: string;
  minimumFontSizePx?: number;
};

function hasHtmlMarkup(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

function parseSizeToPixels(value: string): number | null {
  const normalized = value.trim().toLowerCase();

  const pxMatch = normalized.match(/^(-?\d*\.?\d+)px$/);
  if (pxMatch) {
    return Number(pxMatch[1]);
  }

  const remMatch = normalized.match(/^(-?\d*\.?\d+)rem$/);
  if (remMatch) {
    return Number(remMatch[1]) * 16;
  }

  const emMatch = normalized.match(/^(-?\d*\.?\d+)em$/);
  if (emMatch) {
    return Number(emMatch[1]) * 16;
  }

  const numberMatch = normalized.match(/^(-?\d*\.?\d+)$/);
  if (numberMatch) {
    return Number(numberMatch[1]);
  }

  return null;
}

function normalizeInlineFontSizesWithMinimum(
  html: string,
  minimumFontSizePx: number,
): string {
  if (minimumFontSizePx <= 0 || !/font-size\s*:/i.test(html)) {
    return html;
  }

  if (typeof DOMParser === "undefined") {
    return html.replace(/font-size\s*:\s*([^;"']+)/gi, (match, rawSize) => {
      const pixelValue = parseSizeToPixels(String(rawSize));
      if (pixelValue === null || pixelValue >= minimumFontSizePx) {
        return match;
      }

      return `font-size: ${minimumFontSizePx}px`;
    });
  }

  const parser = new DOMParser();
  const documentRoot = parser.parseFromString(
    `<div id="rich-text-root">${html}</div>`,
    "text/html",
  );
  const root = documentRoot.getElementById("rich-text-root");

  if (!root) {
    return html;
  }

  let hasChanges = false;

  for (const element of root.querySelectorAll<HTMLElement>("[style]")) {
    const inlineFontSize = element.style.fontSize;
    if (!inlineFontSize) {
      continue;
    }

    const pixelValue = parseSizeToPixels(inlineFontSize);
    if (pixelValue === null || pixelValue >= minimumFontSizePx) {
      continue;
    }

    element.style.fontSize = `${minimumFontSizePx}px`;
    hasChanges = true;
  }

  return hasChanges ? root.innerHTML : html;
}

export function RichTextContent({
  html,
  className,
  minimumFontSizePx,
}: RichTextContentProps) {
  const value = (html ?? "").trim();
  const hasMarkup = hasHtmlMarkup(value);
  const resolvedMinimumFontSizePx = Number.isFinite(minimumFontSizePx)
    ? Math.max(0, Number(minimumFontSizePx))
    : 0;

  const normalizedValue = useMemo(() => {
    if (!hasMarkup || resolvedMinimumFontSizePx <= 0) {
      return value;
    }

    return normalizeInlineFontSizesWithMinimum(value, resolvedMinimumFontSizePx);
  }, [hasMarkup, resolvedMinimumFontSizePx, value]);

  const minimumFontSizeStyle =
    resolvedMinimumFontSizePx > 0
      ? { fontSize: `${resolvedMinimumFontSizePx}px` }
      : undefined;

  if (!value) {
    return (
      <p className={cn("text-sm text-stone-500", className)}>
        No explanation yet.
      </p>
    );
  }

  if (!hasMarkup) {
    return (
      <p
        className={cn(
          "leading-relaxed text-stone-700",
          resolvedMinimumFontSizePx > 0 ? undefined : "text-sm",
          className,
        )}
        style={minimumFontSizeStyle}
      >
        {value}
      </p>
    );
  }

  return (
    <div
      className={cn(
        "leading-relaxed text-stone-700 [&_h1]:mt-3 [&_h1]:text-2xl [&_h1]:font-black [&_h1]:text-stone-900 [&_h2]:mt-3 [&_h2]:text-xl [&_h2]:font-black [&_h2]:text-stone-900 [&_h3]:mt-2 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-stone-900 [&_p]:my-2 [&_p]:leading-relaxed [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-amber-300 [&_blockquote]:bg-amber-50 [&_blockquote]:px-3 [&_blockquote]:py-2 [&_a]:font-semibold [&_a]:text-red-700 [&_a]:underline [&_code]:rounded-md [&_code]:bg-stone-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-stone-900 [&_pre]:p-3 [&_pre]:text-stone-100",
        resolvedMinimumFontSizePx > 0 ? undefined : "text-sm",
        className,
      )}
      style={minimumFontSizeStyle}
      // Content is authored through trusted admin rich-text workflows.
      dangerouslySetInnerHTML={{ __html: normalizedValue }}
    />
  );
}
