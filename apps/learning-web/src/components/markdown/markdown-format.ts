import { clampSelection } from "./markdown-format-helpers";
import {
  applyAlignFormat,
  applyBlockStyleFormat,
  applyClearFormatting,
  applyInsertFormat,
  applyLinePrefixFormat,
} from "./markdown-format-block";
import {
  applySpanClassFormat,
  applyTagFormat,
  applyWrapFormat,
} from "./markdown-format-inline";
import type {
  MarkdownEditResult,
  MarkdownFormat,
} from "./markdown-format-types";

export type {
  MarkdownBlockStyle,
  MarkdownEditResult,
  MarkdownFormat,
} from "./markdown-format-types";

export function applyMarkdownFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  format: MarkdownFormat,
): MarkdownEditResult {
  const [start, end] = clampSelection(value, selectionStart, selectionEnd);

  switch (format.kind) {
    case "wrap":
      return applyWrapFormat(value, start, end, format);
    case "spanClass":
      return applySpanClassFormat(value, start, end, format);
    case "tag":
      return applyTagFormat(value, start, end, format);
    case "linePrefix":
      return applyLinePrefixFormat(value, start, end, format);
    case "blockStyle":
      return applyBlockStyleFormat(value, start, end, format);
    case "align":
      return applyAlignFormat(value, start, end, format);
    case "clearFormatting":
      return applyClearFormatting(value, start, end);
    case "insert":
      return applyInsertFormat(value, start, end, format);
    default:
      return { value, selectionStart: start, selectionEnd: end };
  }
}
