import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { Trash2 } from "lucide-react";

function RichTextImageView({ node, deleteNode, editor }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" className="rich-text-image-node group relative inline-block align-middle">
      <img
        src={node.attrs.src as string}
        alt={(node.attrs.alt as string | null) ?? ""}
        className="rich-text-image"
        draggable={false}
      />
      {editor.isEditable ? (
        <button
          type="button"
          contentEditable={false}
          aria-label="Remove image from update"
          title="Remove image"
          onMouseDown={(event) => event.preventDefault()}
          onClick={deleteNode}
          className="absolute right-2 top-2 grid size-8 place-items-center rounded-lg bg-black/75 text-white shadow-lg transition hover:bg-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Trash2 size={15} />
        </button>
      ) : null}
    </NodeViewWrapper>
  );
}

function safeImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
    if (url.protocol === "blob:" && typeof window !== "undefined" && url.origin === window.location.origin) {
      return url.href;
    }
    return null;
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
      mediaId: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-media-id"),
        renderHTML: (attributes) => attributes.mediaId
          ? { "data-media-id": attributes.mediaId }
          : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "img[src]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes({ class: "rich-text-image" }, HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(RichTextImageView);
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
