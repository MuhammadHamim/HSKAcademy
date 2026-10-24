import {
  Bold,
  Code,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  type LucideIcon,
} from "lucide-react";
import {
  MARKDOWN_FORMATS,
  type MarkdownFormat,
  type MarkdownFormatId,
} from "./markdown-format";

type MarkdownToolbarProps = {
  onFormat: (format: MarkdownFormat) => void;
};

const FORMAT_ICONS: Record<MarkdownFormatId, LucideIcon> = {
  bold: Bold,
  italic: Italic,
  heading: Heading2,
  "bullet-list": List,
  "numbered-list": ListOrdered,
  quote: Quote,
  code: Code,
  link: Link2,
};

const TOOLBAR_BUTTON_CLASS =
  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-stone-600 transition-colors hover:bg-amber-100 hover:text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 dark:text-muted-foreground dark:hover:bg-amber-500/15 dark:hover:text-amber-200";

export function MarkdownToolbar({ onFormat }: MarkdownToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Markdown formatting"
      className="flex flex-wrap items-center gap-0.5"
    >
      {MARKDOWN_FORMATS.map((format) => {
        const Icon = FORMAT_ICONS[format.id];

        return (
          <button
            key={format.id}
            type="button"
            title={format.label}
            aria-label={format.label}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onFormat(format)}
            className={TOOLBAR_BUTTON_CLASS}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
