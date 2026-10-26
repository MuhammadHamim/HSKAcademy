import { useEditor, EditorContent } from "@tiptap/react";
import { createRichTextExtensions } from "./richTextExtensions";

/** Safe, read-only renderer for content authored with RichTextEditor. */
export function RichTextContent({
  value,
  className = "",
}: {
  value: string;
  className?: string;
}) {
  const editor = useEditor({
    extensions: createRichTextExtensions(),
    content: value || "",
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: `rich-text-prose announcement-content outline-none ${className}`,
      },
    },
  }, [value]);

  return editor ? <EditorContent editor={editor} /> : null;
}
