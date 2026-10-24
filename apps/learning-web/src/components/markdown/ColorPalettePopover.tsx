import { useEffect, useRef, useState } from "react";
import { Ban, ChevronDown, type LucideIcon } from "lucide-react";
import type { NoteColorOption } from "./rich-text";

type ColorPalettePopoverProps = {
  label: string;
  icon: LucideIcon;
  colors: readonly NoteColorOption[];
  onSelect: (className: string | null) => void;
};

const TRIGGER_BUTTON_CLASS =
  "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-stone-600 transition-colors hover:bg-amber-100 hover:text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 dark:text-muted-foreground dark:hover:bg-amber-500/15 dark:hover:text-amber-200";

export function ColorPalettePopover({
  label,
  icon: Icon,
  colors,
  onSelect,
}: ColorPalettePopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setAlignRight(rect.left > window.innerWidth / 2);
          setIsOpen((current) => !current);
        }}
        className={TRIGGER_BUTTON_CLASS}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden />
        <ChevronDown className="h-3 w-3 opacity-60" aria-hidden />
      </button>

      {isOpen ? (
        <div
          role="dialog"
          aria-label={label}
          className={`absolute top-full z-50 mt-1 w-56 rounded-md border border-amber-200 bg-white p-2 shadow-xl dark:border-amber-500/30 dark:bg-slate-900 ${
            alignRight ? "right-0" : "left-0"
          }`}
        >
          <div className="grid grid-cols-7 gap-1.5">
            {colors.map((color) => (
              <button
                key={color.id}
                type="button"
                title={color.label}
                aria-label={color.label}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onSelect(color.className);
                  setIsOpen(false);
                }}
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-stone-300 bg-white transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 dark:border-slate-600 dark:bg-slate-800"
              >
                {color.swatch ? (
                  <span
                    aria-hidden
                    className="h-4 w-4 rounded-full"
                    style={{ backgroundColor: color.swatch }}
                  />
                ) : (
                  <Ban
                    className="h-3.5 w-3.5 text-stone-500 dark:text-slate-400"
                    aria-hidden
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
