import { applyEdit } from "./markdown-format-helpers";
import {
  findEnclosingSpan,
  findEnclosingTag,
} from "./markdown-html-scan";
import type {
  MarkdownEditResult,
  MarkdownFormat,
} from "./markdown-format-types";

export function applyWrapFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: Extract<MarkdownFormat, { kind: "wrap" }>,
): MarkdownEditResult {
  const selectedText = value.slice(selectionStart, selectionEnd);

  if (format.toggle) {
    if (
      selectedText.length >= format.before.length + format.after.length &&
      selectedText.startsWith(format.before) &&
      selectedText.endsWith(format.after)
    ) {
      const content = selectedText.slice(
        format.before.length,
        selectedText.length - format.after.length,
      );
      return {
        value:
          value.slice(0, selectionStart) + content + value.slice(selectionEnd),
        selectionStart,
        selectionEnd: selectionStart + content.length,
      };
    }

    const outerStart = selectionStart - format.before.length;
    const outerEnd = selectionEnd + format.after.length;
    if (
      outerStart >= 0 &&
      value.slice(outerStart, selectionStart) === format.before &&
      value.slice(selectionEnd, outerEnd) === format.after
    ) {
      return {
        value:
          value.slice(0, outerStart) +
          value.slice(selectionStart, selectionEnd) +
          value.slice(outerEnd),
        selectionStart: outerStart,
        selectionEnd: outerStart + (selectionEnd - selectionStart),
      };
    }
  }

  const content = selectedText || format.placeholder;
  const replacement = `${format.before}${content}${format.after}`;
  const result = applyEdit(
    value,
    selectionStart,
    selectionEnd,
    selectionStart,
    selectionEnd,
    replacement,
  );

  return {
    ...result,
    selectionStart: selectionStart + format.before.length,
    selectionEnd: selectionStart + format.before.length + content.length,
  };
}

export function applySpanClassFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: Extract<MarkdownFormat, { kind: "spanClass" }>,
): MarkdownEditResult {
  const enclosing = findEnclosingSpan(
    value,
    selectionStart,
    selectionEnd,
    format.groupPrefix,
  );

  if (enclosing) {
    const groupClasses = enclosing.classNames.filter((className) =>
      className.startsWith(format.groupPrefix),
    );
    const otherClasses = enclosing.classNames.filter(
      (className) => !className.startsWith(format.groupPrefix),
    );
    const shouldRemove =
      !format.className || groupClasses.includes(format.className);
    const nextClasses = shouldRemove
      ? otherClasses
      : [...otherClasses, format.className];

    const openTag =
      nextClasses.length > 0
        ? `<span class="${nextClasses.join(" ")}">`
        : "";
    const closeTag = nextClasses.length > 0 ? "</span>" : "";
    const inner = value.slice(enclosing.openTagEnd, enclosing.closeStart);
    const nextValue =
      value.slice(0, enclosing.start) +
      openTag +
      inner +
      closeTag +
      value.slice(enclosing.end);

    const openDelta =
      openTag.length - (enclosing.openTagEnd - enclosing.start);
    const closeDelta =
      closeTag.length - (enclosing.end - enclosing.closeStart);

    let nextStart = selectionStart + openDelta;
    let nextEnd = selectionEnd + openDelta;
    if (selectionEnd > enclosing.closeStart) {
      nextEnd += closeDelta;
    }

    nextStart = Math.max(0, Math.min(nextStart, nextValue.length));
    nextEnd = Math.max(nextStart, Math.min(nextEnd, nextValue.length));

    return {
      value: nextValue,
      selectionStart: nextStart,
      selectionEnd: nextEnd,
    };
  }

  if (!format.className) {
    return { value, selectionStart, selectionEnd };
  }

  const content =
    value.slice(selectionStart, selectionEnd) || format.placeholder;
  const openTag = `<span class="${format.className}">`;
  const replacement = `${openTag}${content}</span>`;

  return {
    value:
      value.slice(0, selectionStart) +
      replacement +
      value.slice(selectionEnd),
    selectionStart: selectionStart + openTag.length,
    selectionEnd: selectionStart + openTag.length + content.length,
  };
}

export function applyTagFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: Extract<MarkdownFormat, { kind: "tag" }>,
): MarkdownEditResult {
  const enclosing = findEnclosingTag(
    value,
    selectionStart,
    selectionEnd,
    format.tag,
  );

  if (enclosing) {
    const openLength = enclosing.openTagEnd - enclosing.start;
    const closeLength = enclosing.end - enclosing.closeStart;
    const inner = value.slice(enclosing.openTagEnd, enclosing.closeStart);
    const nextValue =
      value.slice(0, enclosing.start) + inner + value.slice(enclosing.end);

    const nextStart = Math.max(enclosing.start, selectionStart - openLength);
    const nextEnd = Math.max(
      nextStart,
      selectionEnd -
        openLength -
        (selectionEnd > enclosing.closeStart ? closeLength : 0),
    );

    return {
      value: nextValue,
      selectionStart: nextStart,
      selectionEnd: nextEnd,
    };
  }

  const content =
    value.slice(selectionStart, selectionEnd) || format.placeholder;
  const openTag = `<${format.tag}>`;
  const closeTag = `</${format.tag}>`;

  return {
    value:
      value.slice(0, selectionStart) +
      openTag +
      content +
      closeTag +
      value.slice(selectionEnd),
    selectionStart: selectionStart + openTag.length,
    selectionEnd: selectionStart + openTag.length + content.length,
  };
}
