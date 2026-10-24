export type TagRange = {
  start: number;
  openTagEnd: number;
  closeStart: number;
  end: number;
};

export type SpanRange = TagRange & {
  classNames: string[];
};

function parseClassNames(tag: string): string[] {
  const match = tag.match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const rawValue = match?.[1] ?? match?.[2] ?? "";
  return rawValue.split(/\s+/).filter(Boolean);
}

export function findEnclosingSpan(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  groupPrefix: string,
): SpanRange | null {
  const pattern = /<span\b([^>]*)>|<\/span\s*>/gi;
  const stack: Array<{
    start: number;
    openTagEnd: number;
    classNames: string[];
  }> = [];
  const spans: SpanRange[] = [];
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(value))) {
    if (match[0].startsWith("</")) {
      const openTag = stack.pop();
      if (!openTag) {
        continue;
      }

      spans.push({
        ...openTag,
        closeStart: match.index,
        end: pattern.lastIndex,
      });
      continue;
    }

    stack.push({
      start: match.index,
      openTagEnd: pattern.lastIndex,
      classNames: parseClassNames(match[0]),
    });
  }

  const enclosing = spans.filter(
    (span) =>
      span.start <= selectionStart &&
      span.end >= selectionEnd &&
      span.classNames.some((className) => className.startsWith(groupPrefix)),
  );

  enclosing.sort(
    (left, right) => left.end - left.start - (right.end - right.start),
  );

  return enclosing[0] ?? null;
}

export function findEnclosingTag(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  tagName: "u" | "s",
): TagRange | null {
  const pattern = new RegExp(`<${tagName}\\b[^>]*>|</${tagName}\\s*>`, "gi");
  const stack: Array<{ start: number; openTagEnd: number }> = [];
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(value))) {
    if (match[0].startsWith("</")) {
      const openTag = stack.pop();
      if (!openTag) {
        continue;
      }

      if (openTag.start <= selectionStart && pattern.lastIndex >= selectionEnd) {
        return {
          ...openTag,
          closeStart: match.index,
          end: pattern.lastIndex,
        };
      }
      continue;
    }

    stack.push({ start: match.index, openTagEnd: pattern.lastIndex });
  }

  return null;
}
