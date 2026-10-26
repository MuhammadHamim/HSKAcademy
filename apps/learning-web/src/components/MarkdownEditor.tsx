import { Check, X } from "lucide-react";
import { isRichTextEmpty, RichTextEditor } from "@repo/ui";

type EditorProps = { value: string; onChange: (value: string) => void; onSave: () => void; onCancel: () => void; placeholder?: string };

export function MarkdownEditor({ value, onChange, onSave, onCancel, placeholder }: EditorProps) {
  return <div className="space-y-2">
    <RichTextEditor value={value} onChange={onChange} placeholder={placeholder ?? "Write your note…"} />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] text-muted-foreground">Your note is saved privately in this browser.</p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onCancel} className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-accent"><X size={14} />Cancel</button>
        <button type="button" onClick={onSave} disabled={isRichTextEmpty(value)} className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"><Check size={14} />Save note</button>
      </div>
    </div>
  </div>;
}
