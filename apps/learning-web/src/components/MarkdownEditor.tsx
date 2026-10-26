import { Check, X } from "lucide-react";
import { isRichTextEmpty, RichTextEditor } from "@repo/ui";

type EditorProps = { value: string; onChange: (value: string) => void; onSave: () => void; onCancel: () => void; placeholder?: string };

export function MarkdownEditor({ value, onChange, onSave, onCancel, placeholder }: EditorProps) {
  return <div className="min-w-0 space-y-3">
    <RichTextEditor value={value} onChange={onChange} placeholder={placeholder ?? "Write your note…"} />
    <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[11px] text-muted-foreground">Your note is saved privately in this browser.</p>
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <button type="button" onClick={onCancel} className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-accent sm:h-8 sm:flex-none"><X size={14} />Cancel</button>
        <button type="button" onClick={onSave} disabled={isRichTextEmpty(value)} className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:h-8 sm:flex-none"><Check size={14} />Save note</button>
      </div>
    </div>
  </div>;
}
