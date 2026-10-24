import {
  getLineRange,
  replaceBlock,
  stripAlignWrapper,
  stripBlockPrefix,
  stripInlineMarkdown,
  stripNoteHtmlTags,
} from "./markdown-format-helpers";
import type {
  MarkdownEditResult,
  MarkdownFormat,
} from "./markdown-format-types";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripLinePrefix(
  content: string,
  format: Extract<MarkdownFormat, { kind: "linePrefix" }>,
): { content: string; hadPrefix: boolean } {
  if (format.numbered) {
    const match = content.match(/^\d+\.\s+/);
    if (match) {
      return { content: content.slice(match[0].length), hadPrefix: true };
    }
  }

  const marker = format.prefix.trimEnd();
  const requiresSpace = marker !== ">";
  const pattern = new RegExp(
    `^${escapeRegExp(marker)}${requiresSpace ? "\\s+" : "\\s*"}`,
  );
  const match = content.match(pattern);
  if (match) {
    return { content: content.slice(match[0].length), hadPrefix: true };
  }

  return { content, hadPrefix: false };
}

export function applyLinePrefixFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: Extract<MarkdownFormat, { kind: "linePrefix" }>,
): MarkdownEditResult {
  const range = getLineRange(value, selectionStart, selectionEnd);
  const block = value.slice(range.lineStart, range.lineEnd);
  const lines = block.split("\n");

  const entries = lines.map((line) => {
    if (!line.trim()) {
      return { line, indent: "", content: "", hadPrefix: false };
    }

    const indent = line.match(/^\s*/)?.[0] ?? "";
    const rest = line.slice(indent.length);
    const stripped = stripLinePrefix(rest, format);

    return {
      line,
      indent,
      content: stripped.content,
      hadPrefix: stripped.hadPrefix,
    };
  });

  const nonEmpty = entries.filter((entry) => entry.line.trim().length > 0);
  const allPrefixed =
    nonEmpty.length > 0 && nonEmpty.every((entry) => entry.hadPrefix);

  if (nonEmpty.length === 0 && lines.length === 1) {
    const line = lines[0] ?? "";
    const insertAt = range.lineStart + line.length;
    return {
      value:
        value.slice(0, insertAt) + format.prefix + value.slice(insertAt),
      selectionStart: insertAt + format.prefix.length,
      selectionEnd: insertAt + format.prefix.length,
    };
  }

  const nextLines = entries.map((entry) => {
    if (!entry.line.trim()) {
      return entry.line;
    }

    return `${entry.indent}${
      allPrefixed ? entry.content : `${format.prefix}${entry.content}`
    }`;
  });

  return replaceBlock(
    value,
    range,
    nextLines.join("\n"),
    selectionStart,
    selectionEnd,
  );
}

export function applyBlockStyleFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: Extract<MarkdownFormat, { kind: "blockStyle" }>,
): MarkdownEditResult {
  const range = getLineRange(value, selectionStart, selectionEnd);
  const block = value.slice(range.lineStart, range.lineEnd);
  const lines = block.split("\n");

  if (
    block.trim().length === 0 &&
    lines.length === 1 &&
    format.style !== "paragraph"
  ) {
    const prefix =
      format.style === "quote"
        ? "> "
        : `${"#".repeat(Number(format.style.charAt(1)))} `;
    const line = lines[0] ?? "";
    const insertAt = range.lineStart + line.length;

    return {
      value: value.slice(0, insertAt) + prefix + value.slice(insertAt),
      selectionStart: insertAt + prefix.length,
      selectionEnd: insertAt + prefix.length,
    };
  }

  const nextLines = lines.map((line) => {
    if (!line.trim()) {
      return line;
    }

    const { indent, content } = stripBlockPrefix(line);
    if (!content) {
      return line;
    }

    switch (format.style) {
      case "paragraph":
        return `${indent}${content}`;
      case "quote":
        return `${indent}> ${content}`;
      case "h1":
        return `${indent}# ${content}`;
      case "h2":
        return `${indent}## ${content}`;
      case "h3":
        return `${indent}### ${content}`;
      default:
        return line;
    }
  });

  return replaceBlock(
    value,
    range,
    nextLines.join("\n"),
    selectionStart,
    selectionEnd,
  );
}

export function applyAlignFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: Extract<MarkdownFormat, { kind: "align" }>,
): MarkdownEditResult {
  const range = getLineRange(value, selectionStart, selectionEnd);
  const block = value.slice(range.lineStart, range.lineEnd);

  const nextLines = block.split("\n").map((line) => {
    const withoutAlign = stripAlignWrapper(line);

    if (!format.className || !withoutAlign.trim()) {
      return withoutAlign;
    }

    const indent = withoutAlign.match(/^\s*/)?.[0] ?? "";
    const trailing = withoutAlign.match(/\s*$/)?.[0] ?? "";
    const content = withoutAlign.slice(
      indent.length,
      withoutAlign.length - trailing.length,
    );

    if (!content) {
      return withoutAlign;
    }

    return `${indent}<span class="${format.className}">${content}</span>${trailing}`;
  });

  return replaceBlock(
    value,
    range,
    nextLines.join("\n"),
    selectionStart,
    selectionEnd,
  );
}

export function applyClearFormatting(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): MarkdownEditResult {
  const range = getLineRange(value, selectionStart, selectionEnd);
  const block = value.slice(range.lineStart, range.lineEnd);

  const nextLines = block.split("\n").map((line) => {
    const withoutAlign = stripAlignWrapper(line);
    const { indent, content } = stripBlockPrefix(withoutAlign);
    const cleaned = stripInlineMarkdown(stripNoteHtmlTags(content));

    return `${indent}${cleaned}`;
  });

  return replaceBlock(
    value,
    range,
    nextLines.join("\n"),
    selectionStart,
    selectionEnd,
  );
}

export function applyInsertFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: Extract<MarkdownFormat, { kind: "insert" }>,
): MarkdownEditResult {
  return {
    value:
      value.slice(0, selectionStart) +
      format.text +
      value.slice(selectionEnd),
    selectionStart: selectionStart + format.text.length,
    selectionEnd: selectionStart + format.text.length,
  };
}
