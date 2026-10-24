export type EditResult = {
  value: string;
  selectionStart: number;
  selectionEnd: number;
};

export type LineRange = {
  lineStart: number;
  lineEnd: number;
};

const BLOCK_PREFIX_PATTERN = /^(?:#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)/;

const ALIGN_WRAPPER_PATTERN =
  /^(\s*)<span class="hsk-note-align-[^"]*">([\s\S]*)<\/span>(\s*)$/;

export function clampSelection(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): [number, number] {
  const start = Math.max(0, Math.min(selectionStart, value.length));
  const end = Math.max(start, Math.min(selectionEnd, value.length));
  return [start, end];
}

export function applyEdit(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  replaceStart: number,
  replaceEnd: number,
  replacement: string,
): EditResult {
  const safeStart = Math.max(0, Math.min(replaceStart, value.length));
  const safeEnd = Math.max(safeStart, Math.min(replaceEnd, value.length));
  const nextValue =
    value.slice(0, safeStart) + replacement + value.slice(safeEnd);
  const delta = replacement.length - (safeEnd - safeStart);

  const mapPosition = (position: number) => {
    const safePosition = Math.max(0, Math.min(position, value.length));
    if (safePosition <= safeStart) {
      return safePosition;
    }
    if (safePosition >= safeEnd) {
      return safePosition + delta;
    }
    return safeStart + replacement.length;
  };

  return {
    value: nextValue,
    selectionStart: mapPosition(selectionStart),
    selectionEnd: mapPosition(selectionEnd),
  };
}

export function getLineRange(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): LineRange {
  const lineStart =
    selectionStart === 0
      ? 0
      : value.lastIndexOf("\n", selectionStart - 1) + 1;
  const nextLineBreak = value.indexOf("\n", selectionEnd);
  const lineEnd = nextLineBreak === -1 ? value.length : nextLineBreak;

  return { lineStart, lineEnd };
}

function mapWithinLine(
  originalLine: string,
  nextLine: string,
  withinLine: number,
): number {
  if (originalLine === nextLine) {
    return withinLine;
  }

  let commonPrefix = 0;
  const maxPrefix = Math.min(originalLine.length, nextLine.length);
  while (
    commonPrefix < maxPrefix &&
    originalLine[commonPrefix] === nextLine[commonPrefix]
  ) {
    commonPrefix += 1;
  }

  let commonSuffix = 0;
  const maxSuffix = Math.min(
    originalLine.length - commonPrefix,
    nextLine.length - commonPrefix,
  );
  while (
    commonSuffix < maxSuffix &&
    originalLine[originalLine.length - 1 - commonSuffix] ===
      nextLine[nextLine.length - 1 - commonSuffix]
  ) {
    commonSuffix += 1;
  }

  if (withinLine <= commonPrefix) {
    return withinLine;
  }

  if (withinLine >= originalLine.length - commonSuffix) {
    return Math.max(
      0,
      nextLine.length - (originalLine.length - withinLine),
    );
  }

  return Math.min(withinLine, nextLine.length);
}

function mapBlockPosition(
  originalLines: string[],
  nextLines: string[],
  lineStart: number,
  position: number,
): number {
  let originalOffset = lineStart;
  let nextOffset = lineStart;

  for (let index = 0; index < originalLines.length; index += 1) {
    const originalLine = originalLines[index] ?? "";
    const nextLine = nextLines[index] ?? "";
    const originalEnd = originalOffset + originalLine.length;

    if (position <= originalEnd) {
      const withinLine = Math.max(0, position - originalOffset);
      return nextOffset + mapWithinLine(originalLine, nextLine, withinLine);
    }

    originalOffset = originalEnd + 1;
    nextOffset += nextLine.length + 1;
  }

  return nextOffset;
}

export function replaceBlock(
  value: string,
  range: LineRange,
  nextBlock: string,
  selectionStart: number,
  selectionEnd: number,
): EditResult {
  const originalBlock = value.slice(range.lineStart, range.lineEnd);
  const originalLines = originalBlock.split("\n");
  const nextLines = nextBlock.split("\n");

  return {
    value:
      value.slice(0, range.lineStart) +
      nextBlock +
      value.slice(range.lineEnd),
    selectionStart: mapBlockPosition(
      originalLines,
      nextLines,
      range.lineStart,
      selectionStart,
    ),
    selectionEnd: mapBlockPosition(
      originalLines,
      nextLines,
      range.lineStart,
      selectionEnd,
    ),
  };
}

export function stripBlockPrefix(line: string): {
  indent: string;
  content: string;
} {
  const indent = line.match(/^\s*/)?.[0] ?? "";
  const content = line.slice(indent.length).replace(BLOCK_PREFIX_PATTERN, "");

  return { indent, content };
}

export function stripAlignWrapper(line: string): string {
  const match = line.match(ALIGN_WRAPPER_PATTERN);
  return match ? `${match[1]}${match[2]}${match[3]}` : line;
}

export function stripNoteHtmlTags(text: string): string {
  const tagNames = "b|strong|i|em|u|s|strike|del|ins|mark|span|code";

  return text
    .replace(new RegExp(`<(?:${tagNames})\\b[^>]*>`, "gi"), "")
    .replace(new RegExp(`</(?:${tagNames})\\s*>`, "gi"), "");
}

export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/~~([^~\n]+)~~/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/_([^_\n]+)_/g, "$1");
}
