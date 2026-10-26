import { defaultSchema, type Options } from "rehype-sanitize";

const NOTE_SPAN_CLASS_PATTERN =
  /^hsk-note-(?:size|font|color|bg|align)-[a-z0-9-]+$/;

/**
 * Markdown is user-authored, so raw HTML support is limited to the
 * rich-text class names emitted by the note editor. Inline styles,
 * scripts, event handlers, and arbitrary classes are stripped.
 */
export const noteSanitizeSchema: Options = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "u", "mark", "iframe"],
  attributes: {
    ...defaultSchema.attributes,
    span: [["className", NOTE_SPAN_CLASS_PATTERN]],
    iframe: ["src", "width", "height", "frameborder", "allowfullscreen", "allow"],
  },
  protocols: {
    ...defaultSchema.protocols,
    src: ["https"],
  },
};

type HastElement = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: unknown[];
};

function toSafeColorToken(value: string): string | null {
  const hex = value.match(/^#?([\da-f]{6})$/i)?.[1];
  if (hex) return hex.toLowerCase();
  const rgb = value.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
  if (!rgb) return null;
  const channels = rgb.slice(1).map(Number);
  if (channels.some((channel) => channel > 255)) return null;
  return channels.map((channel) => channel.toString(16).padStart(2, "0")).join("");
}

function applySafeNoteStyles(node: unknown): void {
  if (!node || typeof node !== "object") return;
  const element = node as HastElement;
  if (element.type === "element" && element.tagName === "span" && element.properties) {
    const style = typeof element.properties.style === "string" ? element.properties.style : "";
    const classes = Array.isArray(element.properties.className)
      ? element.properties.className.filter((value): value is string => typeof value === "string")
      : [];
    const color = style.match(/(?:^|;)\s*color\s*:\s*(#[\da-f]{6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))/i)?.[1];
    const background = style.match(/(?:^|;)\s*background-color\s*:\s*(#[\da-f]{6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))/i)?.[1];
    const fontSize = style.match(/(?:^|;)\s*font-size\s*:\s*(12|14|18|24|30|36|48|60)px/i)?.[1];
    const colorToken = color ? toSafeColorToken(color) : null;
    const backgroundToken = background ? toSafeColorToken(background) : null;
    if (colorToken) classes.push(`hsk-note-color-${colorToken}`);
    if (backgroundToken) classes.push(`hsk-note-bg-${backgroundToken}`);
    if (fontSize) classes.push(`hsk-note-size-${fontSize}px`);
    delete element.properties.style;
    if (classes.length) element.properties.className = classes;
  }
  element.children?.forEach(applySafeNoteStyles);
}

export function rehypeNoteStyleClasses() {
  return (tree: unknown) => applySafeNoteStyles(tree);
}
