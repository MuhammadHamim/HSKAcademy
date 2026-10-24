import { useRef, useState } from "react";
import { Check, Eye, PencilLine, X } from "lucide-react";
import { cn } from "@repo/utils";
import { MarkdownContent } from "./MarkdownContent";
import { MarkdownToolbar } from "./markdown/MarkdownToolbar";
import {
  applyMarkdownFormat,
  type MarkdownFormat,
} from "./markdown/markdown-format";

type MarkdownEditorProps = {
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
  placeholder?: string;
};

type EditorMode = "write" | "preview";

const MODE_BUTTON_CLASS =
  "inline-flex h-6 cursor-pointer items-center gap-1 rounded px-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50";

const SECONDARY_BUTTON_CLASS =
  "inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-700 transition-colors hover:border-stone-400 hover:bg-stone-50 dark:border-slate-600 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:bg-slate-800";

export function MarkdownEditor({
  value,
  onChange,
  onSave,
  onCancel,
  placeholder = "Write your note in Markdown…",
}: MarkdownEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const selectionRef = useRef({ start: 0, end: 0 });
  const [mode, setMode] = useState<EditorMode>("write");
  const canSave = value.trim().length > 0;

  const rememberSelection = () => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    selectionRef.current = {
      start: textarea.selectionStart,
      end: textarea.selectionEnd,
    };
  };

  const handleFormat = (format: MarkdownFormat) => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    const isFocused = document.activeElement === textarea;
    const start = isFocused
      ? textarea.selectionStart
      : selectionRef.current.start;
    const end = isFocused
      ? textarea.selectionEnd
      : selectionRef.current.end;

    const result = applyMarkdownFormat(value, start, end, format);
    onChange(result.value);

    requestAnimationFrame(() => {
      const nextTextarea = textareaRef.current;
      if (!nextTextarea) {
        return;
      }

      nextTextarea.focus();
      nextTextarea.setSelectionRange(result.selectionStart, result.selectionEnd);
      selectionRef.current = {
        start: result.selectionStart,
        end: result.selectionEnd,
      };
    });
  };

  const handleSave = () => {
    if (canSave) {
      onSave();
    }
  };

  return (
    <div className="rounded-md border border-amber-300/85 bg-white shadow-sm dark:border-amber-500/40 dark:bg-card">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 rounded-t-md border-b border-amber-200/85 bg-amber-50/70 px-2 py-1.5 dark:border-amber-500/25 dark:bg-amber-500/10">
        <div
          role="tablist"
          aria-label="Note editor mode"
          className="flex items-center rounded-md border border-amber-200 bg-white p-0.5 dark:border-amber-500/30 dark:bg-slate-900/70"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "write"}
            onClick={() => setMode("write")}
            className={cn(
              MODE_BUTTON_CLASS,
              mode === "write"
                ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100"
                : "text-stone-600 hover:text-stone-900 dark:text-muted-foreground dark:hover:text-foreground",
            )}
          >
            <PencilLine className="h-3 w-3" aria-hidden />
            Write
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "preview"}
            onClick={() => setMode("preview")}
            className={cn(
              MODE_BUTTON_CLASS,
              mode === "preview"
                ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100"
                : "text-stone-600 hover:text-stone-900 dark:text-muted-foreground dark:hover:text-foreground",
            )}
          >
            <Eye className="h-3 w-3" aria-hidden />
            Preview
          </button>
        </div>

        <span className="text-[10px] font-semibold tabular-nums text-stone-500 dark:text-muted-foreground">
          {value.length} chars
        </span>
      </div>

      {mode === "write" ? (
        <div className="border-b border-amber-200/85 bg-amber-50/40 px-2 py-1.5 dark:border-amber-500/25 dark:bg-amber-500/5">
          <MarkdownToolbar onFormat={handleFormat} />
        </div>
      ) : null}

      {mode === "write" ? (
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onSelect={rememberSelection}
          onBlur={rememberSelection}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              handleSave();
            }
          }}
          autoFocus
          rows={8}
          spellCheck
          aria-label="Grammar note markdown editor"
          placeholder={placeholder}
          className="block min-h-[200px] w-full resize-y bg-transparent px-3 py-2.5 font-mono text-sm leading-relaxed text-stone-800 outline-none placeholder:text-stone-400 focus-visible:ring-0 dark:text-foreground dark:placeholder:text-muted-foreground/70"
        />
      ) : (
        <div className="min-h-[200px] px-3 py-2.5">
          <MarkdownContent
            markdown={value}
            emptyFallback={
              <p className="text-sm italic text-stone-400 dark:text-muted-foreground">
                Nothing to preview yet.
              </p>
            }
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-md border-t border-amber-200/85 bg-amber-50/45 px-2.5 py-2 dark:border-amber-500/25 dark:bg-amber-500/5">
        <p className="text-[10px] leading-tight text-stone-500 dark:text-muted-foreground">
          Select text, then apply size or color. Press{" "}
          <kbd className="rounded border border-stone-300 bg-white px-1 py-0.5 font-sans text-[9px] font-semibold text-stone-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
            Ctrl/⌘ + Enter
          </kbd>{" "}
          to save.
        </p>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className={SECONDARY_BUTTON_CLASS}
          >
            <X className="h-3.5 w-3.5" aria-hidden />
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-md border border-amber-800 bg-amber-700 px-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-400/60 dark:bg-amber-600 dark:text-amber-50 dark:hover:bg-amber-500"
          >
            <Check className="h-3.5 w-3.5" aria-hidden />
            Save note
          </button>
        </div>
      </div>
    </div>
  );
}
