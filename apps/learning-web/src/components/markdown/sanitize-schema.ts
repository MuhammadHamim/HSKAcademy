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
  tagNames: [...(defaultSchema.tagNames ?? []), "u"],
  attributes: {
    ...defaultSchema.attributes,
    span: [["className", NOTE_SPAN_CLASS_PATTERN]],
  },
};
