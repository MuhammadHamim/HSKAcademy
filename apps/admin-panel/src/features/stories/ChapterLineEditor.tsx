import { memo, useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import { pinyin } from "pinyin-pro";
import type { Sentence } from "./story-import.service";

export function ChapterLineEditor({
  lines,
  onChange,
}: {
  lines: Sentence[];
  onChange: (lines: Sentence[]) => void;
}) {
  const update = (index: number, patch: Partial<Sentence>) =>
    onChange(
      lines.map((line, row) => (row === index ? { ...line, ...patch } : line)),
    );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold">Chinese lines & meanings</h3>
          <p className="text-xs text-muted-foreground">
            Add one Chinese sentence or line per row. Its English meaning stays
            beside it.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange([...lines, { hanzi: "", translation: "" }])}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-semibold"
        >
          <Plus size={14} /> Add line
        </button>
      </div>
      {lines.map((line, index) => (
        <ChapterLineRow
          key={index}
          index={index}
          line={line}
          canRemove={lines.length > 1}
          onChange={update}
          onRemove={() => onChange(lines.filter((_, row) => row !== index))}
        />
      ))}
    </div>
  );
}

const ChapterLineRow = memo(function ChapterLineRow({
  index,
  line,
  canRemove,
  onChange,
  onRemove,
}: {
  index: number;
  line: Sentence;
  canRemove: boolean;
  onChange: (index: number, patch: Partial<Sentence>) => void;
  onRemove: () => void;
}) {
  const linePinyin = useMemo(
    () =>
      line.hanzi.trim()
        ? pinyin(line.hanzi.trim())
        : "Pinyin appears automatically as you type.",
    [line.hanzi],
  );

  return (
    <fieldset className="grid gap-3 rounded-md border border-border/70 bg-background p-3 md:grid-cols-2">
      <legend className="px-1 text-xs font-semibold text-muted-foreground">
        Line {index + 1}
      </legend>
      <label className="text-xs font-semibold">
        Chinese
        <textarea
          value={line.hanzi}
          onChange={(event) => onChange(index, { hanzi: event.target.value })}
          rows={2}
          required
          className="admin-input mt-1.5 font-serif text-base"
          placeholder="今天早上，我很早就起床了。"
        />
        <span className="mt-1 block h-8 overflow-hidden text-ellipsis whitespace-nowrap font-normal leading-4 text-muted-foreground">
          {linePinyin}
        </span>
      </label>
      <label className="text-xs font-semibold">
        English meaning
        <textarea
          value={line.translation}
          onChange={(event) =>
            onChange(index, { translation: event.target.value })
          }
          rows={2}
          required
          className="admin-input mt-1.5"
          placeholder="This morning, I got up very early."
        />
      </label>
      <div className="flex justify-end md:col-span-2">
        <button
          type="button"
          disabled={!canRemove}
          onClick={onRemove}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-40"
          aria-label={`Remove line ${index + 1}`}
        >
          <Trash2 size={13} /> Remove line
        </button>
      </div>
    </fieldset>
  );
});
