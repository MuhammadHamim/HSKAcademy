import { ToolbarDivider } from "./ToolbarPrimitives";
import { MarkdownInsertControls } from "./MarkdownInsertControls";
import { MarkdownTypographyControls } from "./MarkdownTypographyControls";
import type { MarkdownFormat } from "./markdown-format-types";

type MarkdownToolbarProps = {
  onFormat: (format: MarkdownFormat) => void;
};

export function MarkdownToolbar({ onFormat }: MarkdownToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Note formatting"
      className="flex flex-wrap items-center gap-1"
    >
      <MarkdownTypographyControls onFormat={onFormat} />
      <ToolbarDivider />
      <MarkdownInsertControls onFormat={onFormat} />
    </div>
  );
}
