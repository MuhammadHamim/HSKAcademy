import { useEffect, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { createRichTextExtensions } from "./richTextExtensions";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  List,
  ListOrdered,
  Heading1,
  Heading2,
  Heading3,
  Link as LinkIcon,
  Table as TableIcon,
  Minus,
  Undo,
  Redo,
  Highlighter,
  Palette,
  Video,
  Plus,
  Trash2,
  Rows3,
  Columns3,
  Check,
  X,
} from "lucide-react";

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  onPasteImage?: (file: File) => Promise<string>;
  onImagePasteStateChange?: (uploading: boolean) => void;
  onImagePasteError?: (error: unknown) => void;
  placeholder?: string;
  className?: string;
  contentClassName?: string;
}

const FONT_SIZES = [
  { label: "12px", value: "12px" },
  { label: "14px", value: "14px" },
  { label: "18px", value: "18px" },
  { label: "24px", value: "24px" },
  { label: "30px", value: "30px" },
  { label: "36px", value: "36px" },
  { label: "48px", value: "48px" },
  { label: "60px", value: "60px" },
] as const;

export function isRichTextEmpty(value: string): boolean {
  if (typeof DOMParser === "undefined") {
    return !value.replace(/<[^>]*>/g, "").trim() && !/<img\b/i.test(value);
  }
  const document = new DOMParser().parseFromString(value, "text/html");
  return (
    !document.body.textContent?.trim() && !document.body.querySelector("img")
  );
}

function ToolbarButton({
  onClick,
  active,
  disabled,
  title,
  children,
  className = "",
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      disabled={disabled}
      title={title}
      className={`flex h-8 w-8 items-center justify-center rounded text-xs transition-all sm:h-7 sm:w-7 ${
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      } disabled:cursor-not-allowed disabled:opacity-30 ${className}`}
    >
      {children}
    </button>
  );
}

function Sep() {
  return <div className="mx-1 h-5 w-px shrink-0 bg-border/60" />;
}

function SelectionBubble({
  editor,
  onLinkClick,
}: {
  editor: ReturnType<typeof useEditor>;
  onLinkClick: () => void;
}) {
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (!editor) return;

    const update = () => {
      const { empty } = editor.state.selection;
      if (empty || editor.isActive("table")) {
        setRect(null);
        return;
      }
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) {
        setRect(null);
        return;
      }
      setRect(sel.getRangeAt(0).getBoundingClientRect());
    };

    const blurHandler = () => setRect(null);

    editor.on("selectionUpdate", update);
    editor.on("blur", blurHandler);

    return () => {
      editor.off("selectionUpdate", update);
      editor.off("blur", blurHandler);
    };
  }, [editor]);

  if (!rect || !editor) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: Math.max(8, rect.top - 44),
        left: rect.left + rect.width / 2,
        transform: "translateX(-50%)",
        zIndex: 9999,
      }}
      onMouseDown={(e) => e.preventDefault()}
      className="flex items-center gap-0.5 rounded-md border border-border/60 bg-popover p-1 shadow-lg"
    >
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleBold().run()}
        active={editor.isActive("bold")}
        title="Bold"
      >
        <Bold className="h-3 w-3" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleItalic().run()}
        active={editor.isActive("italic")}
        title="Italic"
      >
        <Italic className="h-3 w-3" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        active={editor.isActive("underline")}
        title="Underline"
      >
        <UnderlineIcon className="h-3 w-3" />
      </ToolbarButton>
      <div className="mx-0.5 h-4 w-px bg-border/60" />
      <ToolbarButton
        onClick={onLinkClick}
        active={editor.isActive("link")}
        title="Link"
      >
        <LinkIcon className="h-3 w-3" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleHighlight().run()}
        active={editor.isActive("highlight")}
        title="Highlight"
      >
        <Highlighter className="h-3 w-3" />
      </ToolbarButton>
    </div>
  );
}

function EmptyLineMenu({
  editor,
  onVideoClick,
}: {
  editor: ReturnType<typeof useEditor>;
  onVideoClick: () => void;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!editor) return;

    const update = () => {
      const { $anchor, empty } = editor.state.selection;
      setVisible(
        empty &&
          $anchor.parent.type.name === "paragraph" &&
          $anchor.parent.textContent === "",
      );
    };

    editor.on("selectionUpdate", update);
    editor.on("transaction", update);

    return () => {
      editor.off("selectionUpdate", update);
      editor.off("transaction", update);
    };
  }, [editor]);

  if (!visible || !editor) return null;

  return (
    <div
      contentEditable={false}
      className="flex items-center gap-0.5 rounded-md border border-border/50 bg-popover/90 p-1 shadow-sm backdrop-blur-sm"
    >
      <span className="px-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/50">
        Insert
      </span>
      <Sep />
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        active={editor.isActive("heading", { level: 1 })}
        title="Heading 1"
      >
        <Heading1 className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        active={editor.isActive("heading", { level: 2 })}
        title="Heading 2"
      >
        <Heading2 className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        active={editor.isActive("heading", { level: 3 })}
        title="Heading 3"
      >
        <Heading3 className="h-3.5 w-3.5" />
      </ToolbarButton>
      <Sep />
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        active={editor.isActive("bulletList")}
        title="Bullet List"
      >
        <List className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        active={editor.isActive("orderedList")}
        title="Numbered List"
      >
        <ListOrdered className="h-3.5 w-3.5" />
      </ToolbarButton>
      <Sep />
      <ToolbarButton
        onClick={() =>
          editor
            .chain()
            .focus()
            .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
            .run()
        }
        title="Insert Table"
      >
        <TableIcon className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        title="Horizontal Rule"
      >
        <Minus className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton onClick={onVideoClick} title="Embed Video">
        <Video className="h-3.5 w-3.5" />
      </ToolbarButton>
    </div>
  );
}

export function RichTextEditor({
  value,
  onChange,
  onPasteImage,
  onImagePasteStateChange,
  onImagePasteError,
  placeholder = "Describe the product in detail...",
  className,
  contentClassName,
}: RichTextEditorProps) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const linkInputRef = useRef<HTMLInputElement>(null);
  const linkSelFrom = useRef<number | null>(null);
  const linkSelTo = useRef<number | null>(null);

  const [videoOpen, setVideoOpen] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const videoInputRef = useRef<HTMLInputElement>(null);

  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const tableMenuRef = useRef<HTMLDivElement>(null);

  const textColorInputRef = useRef<HTMLInputElement>(null);
  const highlightColorInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const [pastingImages, setPastingImages] = useState(false);

  const suppressNextUpdate = useRef(false);
  const isInternalChange = useRef(false);

  const editor = useEditor({
    extensions: createRichTextExtensions(),
    content: value || "",
    onUpdate: ({ editor: currentEditor }) => {
      if (suppressNextUpdate.current) {
        suppressNextUpdate.current = false;
        return;
      }
      isInternalChange.current = true;
      onChange(currentEditor.getHTML());
    },
    editorProps: {
      attributes: {
        class: `min-h-[240px] max-h-[60vh] overflow-x-auto overflow-y-auto break-words [overflow-wrap:anywhere] px-3 py-4 text-sm outline-none product-description editor-content rich-text-prose sm:min-h-[320px] sm:max-h-[600px] sm:px-6 sm:py-5 ${contentClassName ?? ""}`,
      },
      transformPastedHTML(html: string): string {
        const element = document.createElement("div");
        element.innerHTML = html;

        element
          .querySelectorAll("meta, link, style, script, head")
          .forEach((node) => node.remove());

        element.querySelectorAll("*").forEach((node) => {
          const current = node as Element;

          current.removeAttribute("style");
          current.removeAttribute("class");
          current.removeAttribute("id");
          current.removeAttribute("dir");
          current.removeAttribute("lang");
          current.removeAttribute("align");
          current.removeAttribute("valign");
          current.removeAttribute("bgcolor");
          current.removeAttribute("color");
          current.removeAttribute("face");
          current.removeAttribute("size");
          current.removeAttribute("width");
          current.removeAttribute("height");

          for (const attr of [...current.attributes]) {
            if (attr.name.startsWith("data-")) {
              current.removeAttribute(attr.name);
            }
          }
        });

        return element.innerHTML;
      },
      handlePaste: (_view, event) => {
        if (!onPasteImage || pastingImages) return false;
        const clipboardItems = Array.from(event.clipboardData?.items ?? []);
        const imageFiles = clipboardItems
          .filter(
            (item) => item.kind === "file" && item.type.startsWith("image/"),
          )
          .map((item) => item.getAsFile())
          .filter((file): file is File => file instanceof File);
        if (imageFiles.length === 0) return false;

        event.preventDefault();
        const currentEditor = editorRef.current;
        if (!currentEditor) return true;

        setPastingImages(true);
        onImagePasteStateChange?.(true);
        currentEditor.setEditable(false);
        void (async () => {
          try {
            for (const [index, file] of imageFiles.entries()) {
              const name =
                file.name || `pasted-image-${Date.now()}-${index + 1}.png`;
              const uploadFile = file.name
                ? file
                : new File([file], name, { type: file.type || "image/png" });
              const src = await onPasteImage(uploadFile);
              currentEditor
                .chain()
                .focus()
                .setRichTextImage({ src, alt: name })
                .run();
            }
          } catch (error) {
            onImagePasteError?.(error);
          } finally {
            currentEditor.setEditable(true);
            setPastingImages(false);
            onImagePasteStateChange?.(false);
          }
        })();
        return true;
      },
    },
  });
  editorRef.current = editor;

  useEffect(() => {
    if (!editor) return;
    if (isInternalChange.current) {
      isInternalChange.current = false;
      return;
    }
    const current = editor.getHTML();
    if (value !== current) {
      suppressNextUpdate.current = true;
      editor.commands.setContent(value || "");

      const normalized = editor.getHTML();
      if (normalized !== (value || "")) {
        queueMicrotask(() => onChange(normalized));
      }
    }
  }, [value, editor, onChange]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        tableMenuRef.current &&
        !tableMenuRef.current.contains(e.target as Node)
      ) {
        setTableMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  if (!editor) return null;

  const activeHeading = editor.isActive("heading", { level: 1 })
    ? "1"
    : editor.isActive("heading", { level: 2 })
      ? "2"
      : editor.isActive("heading", { level: 3 })
        ? "3"
        : "";

  const activeFontSize =
    (editor.getAttributes("textStyle").fontSize as string | undefined) ?? "";

  const activeTextColor =
    (editor.getAttributes("textStyle").color as string | undefined) ??
    "#000000";

  const activeHighlight = editor.isActive("highlight")
    ? ((editor.getAttributes("highlight").color as string | undefined) ??
      "#ffff00")
    : "#ffff00";

  function openLinkPopover() {
    const current = editor.getAttributes("link").href as string | undefined;
    setLinkUrl(current ?? "");
    linkSelFrom.current = editor.state.selection.from;
    linkSelTo.current = editor.state.selection.to;
    setLinkOpen(true);
    setTimeout(() => linkInputRef.current?.focus(), 0);
  }

  function applyLink() {
    const url = linkUrl.trim();
    const from = linkSelFrom.current;
    const to = linkSelTo.current;
    linkSelFrom.current = null;
    linkSelTo.current = null;

    const chain = editor.chain().focus();

    const withSelection =
      from !== null && to !== null && from !== to
        ? chain.setTextSelection({ from, to })
        : chain;

    if (!url) {
      withSelection.extendMarkRange("link").unsetLink().run();
    } else {
      withSelection
        .extendMarkRange("link")
        .setLink({ href: url, target: "_blank" })
        .run();
    }

    onChange(editor.getHTML());

    setLinkOpen(false);
    setLinkUrl("");
  }

  function removeLink() {
    const from = linkSelFrom.current;
    const to = linkSelTo.current;
    linkSelFrom.current = null;
    linkSelTo.current = null;

    const chain = editor.chain().focus();

    const withSelection =
      from !== null && to !== null && from !== to
        ? chain.setTextSelection({ from, to })
        : chain;

    withSelection.extendMarkRange("link").unsetLink().run();
    onChange(editor.getHTML());

    setLinkOpen(false);
    setLinkUrl("");
  }

  function insertVideo() {
    const url = videoUrl.trim();
    if (!url) return;

    const ok = editor.chain().focus().setVideoEmbed(url).run();
    if (!ok) {
      alert(
        "Could not parse the URL. Please use a valid YouTube or Vimeo link.",
      );
      return;
    }

    setVideoOpen(false);
    setVideoUrl("");
  }

  return (
    <>
      <SelectionBubble editor={editor} onLinkClick={openLinkPopover} />

      <div
        className={`w-full min-w-0 max-w-full overflow-visible rounded-xl border border-border/50 bg-card shadow-sm transition-all focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/10 ${className ?? ""}`}
      >
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1 border-b border-border/50 bg-muted/30 px-2 py-2 sm:gap-0.5 sm:py-1.5">
          <ToolbarButton
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            title="Undo (Ctrl+Z)"
          >
            <Undo className="h-3.5 w-3.5" />
          </ToolbarButton>
          <ToolbarButton
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo className="h-3.5 w-3.5" />
          </ToolbarButton>

          <Sep />

          <select
            value={activeHeading}
            onChange={(e) => {
              const selectedValue = e.target.value;
              if (selectedValue === "") {
                editor.chain().focus().setParagraph().run();
              } else {
                editor
                  .chain()
                  .focus()
                  .toggleHeading({ level: Number(selectedValue) as 1 | 2 | 3 })
                  .run();
              }
            }}
            className="h-8 max-w-full rounded border border-border/40 bg-card px-1.5 text-[11px] font-semibold text-foreground outline-none focus:border-primary/60 cursor-pointer sm:h-7"
            title="Block Type"
          >
            <option value="">Paragraph</option>
            <option value="1">Heading 1</option>
            <option value="2">Heading 2</option>
            <option value="3">Heading 3</option>
          </select>

          <Sep />

          <select
            value={activeFontSize}
            onChange={(e) => {
              const selectedValue = e.target.value;
              if (selectedValue) {
                editor.chain().focus().setFontSize(selectedValue).run();
              } else {
                editor.chain().focus().unsetFontSize().run();
              }
            }}
            className="h-8 w-[4.5rem] rounded border border-border/40 bg-card px-1.5 text-[11px] text-foreground outline-none focus:border-primary/60 cursor-pointer sm:h-7 sm:w-[5.5rem]"
            title="Font Size (px)"
          >
            <option value="">Default</option>
            {FONT_SIZES.map((font) => (
              <option key={font.value} value={font.value}>
                {font.label}
              </option>
            ))}
          </select>

          <Sep />

          <ToolbarButton
            onClick={() => editor.chain().focus().toggleBold().run()}
            active={editor.isActive("bold")}
            title="Bold (Ctrl+B)"
          >
            <Bold className="h-3.5 w-3.5" />
          </ToolbarButton>
          <ToolbarButton
            onClick={() => editor.chain().focus().toggleItalic().run()}
            active={editor.isActive("italic")}
            title="Italic (Ctrl+I)"
          >
            <Italic className="h-3.5 w-3.5" />
          </ToolbarButton>
          <ToolbarButton
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            active={editor.isActive("underline")}
            title="Underline (Ctrl+U)"
          >
            <UnderlineIcon className="h-3.5 w-3.5" />
          </ToolbarButton>

          <Sep />

          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                textColorInputRef.current?.click();
              }}
              title="Text Color"
              className="flex h-7 w-7 flex-col items-center justify-center gap-0.5 rounded text-muted-foreground transition-all hover:bg-accent hover:text-accent-foreground"
            >
              <Palette className="h-3.5 w-3.5" />
              <div
                className="h-1 w-4 rounded-full"
                style={{ backgroundColor: activeTextColor }}
              />
            </button>
            <input
              ref={textColorInputRef}
              type="color"
              value={activeTextColor}
              onChange={(e) =>
                editor.chain().focus().setColor(e.target.value).run()
              }
              className="pointer-events-none absolute h-px w-px opacity-0"
              tabIndex={-1}
              aria-hidden="true"
            />
          </div>

          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                highlightColorInputRef.current?.click();
              }}
              title="Highlight Color"
              className="flex h-7 w-7 flex-col items-center justify-center gap-0.5 rounded text-muted-foreground transition-all hover:bg-accent hover:text-accent-foreground"
            >
              <Highlighter className="h-3.5 w-3.5" />
              <div
                className="h-1 w-4 rounded-full"
                style={{ backgroundColor: activeHighlight }}
              />
            </button>
            <input
              ref={highlightColorInputRef}
              type="color"
              value={activeHighlight}
              onChange={(e) =>
                editor
                  .chain()
                  .focus()
                  .toggleHighlight({ color: e.target.value })
                  .run()
              }
              className="pointer-events-none absolute h-px w-px opacity-0"
              tabIndex={-1}
              aria-hidden="true"
            />
          </div>

          <Sep />

          <ToolbarButton
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            active={editor.isActive("bulletList")}
            title="Bullet List"
          >
            <List className="h-3.5 w-3.5" />
          </ToolbarButton>
          <ToolbarButton
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            active={editor.isActive("orderedList")}
            title="Numbered List"
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </ToolbarButton>

          <Sep />

          <ToolbarButton
            onClick={openLinkPopover}
            active={editor.isActive("link") || linkOpen}
            title="Insert / Edit Link"
          >
            <LinkIcon className="h-3.5 w-3.5" />
          </ToolbarButton>

          <Sep />

          <div className="relative" ref={tableMenuRef}>
            <ToolbarButton
              onClick={() => setTableMenuOpen((open) => !open)}
              active={editor.isActive("table") || tableMenuOpen}
              title="Table Operations"
            >
              <TableIcon className="h-3.5 w-3.5" />
            </ToolbarButton>

            {tableMenuOpen && (
              <div className="absolute left-0 top-full z-50 mt-1 min-w-45 rounded-md border border-border/60 bg-popover py-1 shadow-md">
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    editor
                      .chain()
                      .focus()
                      .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                      .run();
                    setTableMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent"
                >
                  <Plus className="h-3 w-3" /> Insert Table (3x3)
                </button>
                <div className="my-1 border-t border-border/40" />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    editor.chain().focus().addRowAfter().run();
                    setTableMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent"
                >
                  <Rows3 className="h-3 w-3" /> Add Row Below
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    editor.chain().focus().deleteRow().run();
                    setTableMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent"
                >
                  <Trash2 className="h-3 w-3" /> Delete Row
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    editor.chain().focus().addColumnAfter().run();
                    setTableMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent"
                >
                  <Columns3 className="h-3 w-3" /> Add Col Right
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    editor.chain().focus().deleteColumn().run();
                    setTableMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent"
                >
                  <Trash2 className="h-3 w-3" /> Delete Col
                </button>
                <div className="my-1 border-t border-border/40" />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    editor.chain().focus().deleteTable().run();
                    setTableMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3 w-3" /> Delete Table
                </button>
              </div>
            )}
          </div>

          <ToolbarButton
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            title="Horizontal Rule"
          >
            <Minus className="h-3.5 w-3.5" />
          </ToolbarButton>

          <ToolbarButton
            onClick={() => setVideoOpen((open) => !open)}
            active={videoOpen}
            title="Embed YouTube / Vimeo"
          >
            <Video className="h-3.5 w-3.5" />
          </ToolbarButton>
        </div>

        {linkOpen && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 border-b border-border/40 bg-muted/20 px-3 py-2">
            <LinkIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              ref={linkInputRef}
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyLink();
                if (e.key === "Escape") setLinkOpen(false);
              }}
              placeholder="https://example.com"
              className="min-w-[10rem] flex-1 rounded border border-border/40 bg-background px-2.5 py-2 text-xs outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
            <button
              type="button"
              onClick={applyLink}
              className="flex h-8 shrink-0 items-center gap-1 rounded bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground hover:opacity-90"
            >
              <Check className="h-3 w-3" /> Apply
            </button>
            {editor.isActive("link") && (
              <button
                type="button"
                onClick={removeLink}
                className="flex h-8 shrink-0 items-center gap-1 rounded bg-destructive/10 px-2.5 text-[11px] font-semibold text-destructive hover:bg-destructive/20"
              >
                <Trash2 className="h-3 w-3" /> Remove
              </button>
            )}
            <button
              type="button"
              onClick={() => setLinkOpen(false)}
              className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {videoOpen && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 border-b border-border/40 bg-muted/20 px-3 py-2">
            <Video className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              ref={videoInputRef}
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") insertVideo();
                if (e.key === "Escape") setVideoOpen(false);
              }}
              placeholder="YouTube or Vimeo URL..."
              className="min-w-[10rem] flex-1 rounded border border-border/40 bg-background px-2.5 py-2 text-xs outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
            <button
              type="button"
              onClick={insertVideo}
              className="flex h-8 shrink-0 items-center gap-1 rounded bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground hover:opacity-90"
            >
              <Check className="h-3 w-3" /> Embed
            </button>
            <button
              type="button"
              onClick={() => setVideoOpen(false)}
              className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="relative">
          {editor.isEmpty && (
            <div className="pointer-events-none absolute left-6 top-5 select-none text-[13px] italic text-muted-foreground/30">
              {placeholder}
            </div>
          )}
          <div className="px-6 pt-2 empty-line-menu">
            <EmptyLineMenu
              editor={editor}
              onVideoClick={() => {
                setVideoOpen(true);
                setTimeout(() => videoInputRef.current?.focus(), 0);
              }}
            />
          </div>
          <EditorContent editor={editor} />
        </div>

        <div className="flex items-center justify-end border-t border-border/30 px-4 py-1.5">
          <span className="text-[10px] text-muted-foreground/40">
            {pastingImages
              ? "Uploading pasted image…"
              : editor.getText().trim().length > 0
                ? `${editor.getText().trim().split(/\s+/).length} words`
                : "Start writing..."}
          </span>
        </div>
      </div>
    </>
  );
}
