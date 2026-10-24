import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Code,
  Eraser,
  Link2,
  List,
  ListOrdered,
  Minus,
  type LucideIcon,
} from "lucide-react";
import { ToolbarButton, ToolbarDivider } from "./ToolbarPrimitives";
import { NOTE_ALIGNMENTS } from "./rich-text";
import type { MarkdownFormat } from "./markdown-format-types";

type MarkdownInsertControlsProps = {
  onFormat: (format: MarkdownFormat) => void;
};

const ALIGNMENT_ICONS: Record<string, LucideIcon> = {
  left: AlignLeft,
  center: AlignCenter,
  right: AlignRight,
  justify: AlignJustify,
};

export function MarkdownInsertControls({
  onFormat,
}: MarkdownInsertControlsProps) {
  return (
    <>
      <div className="flex items-center gap-0.5">
        {NOTE_ALIGNMENTS.map((alignment) => {
          const Icon = ALIGNMENT_ICONS[alignment.id] ?? AlignLeft;

          return (
            <ToolbarButton
              key={alignment.id}
              label={alignment.label}
              icon={Icon}
              onClick={() =>
                onFormat({
                  kind: "align",
                  className: alignment.className,
                  placeholder: "text",
                })
              }
            />
          );
        })}
      </div>

      <ToolbarDivider />

      <div className="flex items-center gap-0.5">
        <ToolbarButton
          label="Bullet list"
          icon={List}
          onClick={() =>
            onFormat({
              kind: "linePrefix",
              prefix: "- ",
              placeholder: "List item",
            })
          }
        />
        <ToolbarButton
          label="Numbered list"
          icon={ListOrdered}
          onClick={() =>
            onFormat({
              kind: "linePrefix",
              prefix: "1. ",
              placeholder: "List item",
              numbered: true,
            })
          }
        />
        <ToolbarButton
          label="Inline code"
          icon={Code}
          onClick={() =>
            onFormat({
              kind: "wrap",
              before: "`",
              after: "`",
              placeholder: "code",
              toggle: true,
            })
          }
        />
        <ToolbarButton
          label="Link"
          icon={Link2}
          onClick={() =>
            onFormat({
              kind: "wrap",
              before: "[",
              after: "](https://)",
              placeholder: "link text",
            })
          }
        />
        <ToolbarButton
          label="Divider"
          icon={Minus}
          onClick={() => onFormat({ kind: "insert", text: "\n\n---\n\n" })}
        />
        <ToolbarButton
          label="Clear formatting"
          icon={Eraser}
          onClick={() => onFormat({ kind: "clearFormatting" })}
        />
      </div>
    </>
  );
}
