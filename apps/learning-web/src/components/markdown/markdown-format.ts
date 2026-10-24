export type MarkdownFormatId =
  | "bold"
  | "italic"
  | "heading"
  | "bullet-list"
  | "numbered-list"
  | "quote"
  | "code"
  | "link";

type WrapMarkdownFormat = {
  kind: "wrap";
  id: MarkdownFormatId;
  label: string;
  before: string;
  after: string;
  placeholder: string;
};

type LinePrefixMarkdownFormat = {
  kind: "linePrefix";
  id: MarkdownFormatId;
  label: string;
  prefix: string;
  placeholder: string;
};

export type MarkdownFormat = WrapMarkdownFormat | LinePrefixMarkdownFormat;

export type MarkdownEditResult = {
  value: string;
  selectionStart: number;
  selectionEnd: number;
};

export const MARKDOWN_FORMATS: readonly MarkdownFormat[] = [
  {
    kind: "wrap",
    id: "bold",
    label: "Bold",
    before: "**",
    after: "**",
    placeholder: "bold text",
  },
  {
    kind: "wrap",
    id: "italic",
    label: "Italic",
    before: "_",
    after: "_",
    placeholder: "italic text",
  },
  {
    kind: "linePrefix",
    id: "heading",
    label: "Heading",
    prefix: "## ",
    placeholder: "Heading",
  },
  {
    kind: "linePrefix",
    id: "bullet-list",
    label: "Bullet list",
    prefix: "- ",
    placeholder: "List item",
  },
  {
    kind: "linePrefix",
    id: "numbered-list",
    label: "Numbered list",
    prefix: "1. ",
    placeholder: "List item",
  },
  {
    kind: "linePrefix",
    id: "quote",
    label: "Quote",
    prefix: "> ",
    placeholder: "Quote",
  },
  {
    kind: "wrap",
    id: "code",
    label: "Inline code",
    before: "`",
    after: "`",
    placeholder: "code",
  },
  {
    kind: "wrap",
    id: "link",
    label: "Link",
    before: "[",
    after: "](https://)",
    placeholder: "link text",
  },
];

function applyWrapFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: WrapMarkdownFormat,
): MarkdownEditResult {
  const selectedText = value.slice(selectionStart, selectionEnd);
  const content = selectedText || format.placeholder;
  const nextValue = `${value.slice(0, selectionStart)}${format.before}${content}${format.after}${value.slice(selectionEnd)}`;

  return {
    value: nextValue,
    selectionStart: selectionStart + format.before.length,
    selectionEnd: selectionStart + format.before.length + content.length,
  };
}

function applyLinePrefixFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: LinePrefixMarkdownFormat,
): MarkdownEditResult {
  const lineStart =
    selectionStart === 0
      ? 0
      : value.lastIndexOf("\n", selectionStart - 1) + 1;
  const nextLineBreak = value.indexOf("\n", selectionEnd);
  const lineEnd = nextLineBreak === -1 ? value.length : nextLineBreak;
  const block = value.slice(lineStart, lineEnd);
  const nextBlock = block
    .split("\n")
    .map((line) =>
      line.trim().length === 0 ? format.prefix : `${format.prefix}${line}`,
    )
    .join("\n");

  return {
    value: `${value.slice(0, lineStart)}${nextBlock}${value.slice(lineEnd)}`,
    selectionStart: selectionStart + format.prefix.length,
    selectionEnd: selectionEnd + (nextBlock.length - block.length),
  };
}

export function applyMarkdownFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: MarkdownFormat,
): MarkdownEditResult {
  if (format.kind === "wrap") {
    return applyWrapFormat(value, selectionStart, selectionEnd, format);
  }

  return applyLinePrefixFormat(value, selectionStart, selectionEnd, format);
}
