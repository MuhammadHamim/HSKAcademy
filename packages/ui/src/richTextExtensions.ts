import StarterKit from "@tiptap/starter-kit";
import { Underline } from "@tiptap/extension-underline";
import { TextStyle } from "@tiptap/extension-text-style";
import { Color } from "@tiptap/extension-color";
import { Highlight } from "@tiptap/extension-highlight";
import { Link } from "@tiptap/extension-link";
import {
  Table,
  TableRow,
  TableHeader,
  TableCell,
} from "@tiptap/extension-table";
import { FontSize } from "./extensions/FontSize";
import { VideoEmbed } from "./extensions/VideoEmbed";
import { RichTextImage } from "./extensions/RichTextImage";

/** Keep the editor, learner view, and admin preview on the same document schema. */
export function createRichTextExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      horizontalRule: {},
      link: false,
      underline: false,
    }),
    Underline,
    TextStyle,
    Color,
    Highlight.configure({ multicolor: true }),
    FontSize,
    Link.configure({
      openOnClick: false,
      HTMLAttributes: {
        class: "rich-text-link",
        target: "_blank",
        rel: "noopener noreferrer",
      },
    }),
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    VideoEmbed,
    RichTextImage,
  ];
}
