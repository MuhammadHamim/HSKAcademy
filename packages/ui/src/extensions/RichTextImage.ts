import { Node, mergeAttributes } from "@tiptap/core";

function safeImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    richTextImage: {
      setRichTextImage: (attributes: { src: string; alt?: string }) => ReturnType;
    };
  }
}

/** Image node for uploaded editor images; data URLs are deliberately excluded. */
export const RichTextImage = Node.create({
  name: "richTextImage",
  group: "inline",
  inline: true,
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (element) => safeImageUrl(element.getAttribute("src")),
        renderHTML: (attributes) => {
          const src = safeImageUrl(attributes.src);
          return src ? { src } : {};
        },
      },
      alt: {
        default: "",
        parseHTML: (element) => element.getAttribute("alt") ?? "",
        renderHTML: (attributes) => ({ alt: attributes.alt ?? "" }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "img[src]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes({ class: "rich-text-image" }, HTMLAttributes)];
  },

  addCommands() {
    return {
      setRichTextImage:
        (attributes) =>
        ({ commands }) => {
          const src = safeImageUrl(attributes.src);
          return src
            ? commands.insertContent({ type: this.name, attrs: { ...attributes, src } })
            : false;
        },
    };
  },
});
