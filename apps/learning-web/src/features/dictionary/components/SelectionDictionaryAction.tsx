import { useEffect, useState } from "react";
import { BookText, Languages, BookmarkPlus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { addMyWord } from "@/features/my-words/my-words.service";
import { requestDictionaryModalOpen } from "./dictionary-modal-events";
import { SelectionPinyinModal } from "./SelectionPinyinModal";

const DICTIONARY_CHINESE_CHAR_PATTERN = /[\u3400-\u9fff]/;
const MAX_DICTIONARY_QUERY_LENGTH = 80;
const MIN_NON_CHINESE_QUERY_LENGTH = 2;
const SELECTION_ACTION_HORIZONTAL_PADDING = 28;
const SELECTION_ACTION_EDGE_PADDING = 10;

type SelectionDictionaryActionProps = {
  onDictionaryIntent?: () => void;
};

type SelectionDictionaryState = {
  text: string;
  left: number;
  top: number;
  placement: "above" | "below";
  prefersChinese: boolean;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function getContainerElement(node: Node | null): HTMLElement | null {
  if (!node) {
    return null;
  }

  if (node instanceof HTMLElement) {
    return node;
  }

  return node.parentElement;
}

function isSelectionIgnored(container: HTMLElement | null): boolean {
  if (!container) {
    return true;
  }

  return Boolean(
    container.closest(
      [
        "input",
        "textarea",
        "select",
        "a",
        "[contenteditable='true']",
        "[role='textbox']",
        "#dictionary-search-modal",
        "#selection-pinyin-modal",
        "[data-disable-selection-dictionary='true']",
      ].join(","),
    ),
  );
}

function normalizeSelectionQuery(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, MAX_DICTIONARY_QUERY_LENGTH);
}

function getSelectionDictionaryState(): SelectionDictionaryState | null {
  if (typeof window === "undefined") {
    return null;
  }

  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }

  const normalizedQuery = normalizeSelectionQuery(selection.toString());
  if (!normalizedQuery) {
    return null;
  }

  const hasChineseCharacter =
    DICTIONARY_CHINESE_CHAR_PATTERN.test(normalizedQuery);
  const compactLength = normalizedQuery.replace(/\s+/g, "").length;
  if (!hasChineseCharacter && compactLength < MIN_NON_CHINESE_QUERY_LENGTH) {
    return null;
  }

  const selectionRange = selection.getRangeAt(0);
  const containerElement = getContainerElement(
    selectionRange.commonAncestorContainer,
  );

  if (isSelectionIgnored(containerElement)) {
    return null;
  }

  const selectionRect = selectionRange.getBoundingClientRect();
  if (selectionRect.width === 0 && selectionRect.height === 0) {
    return null;
  }

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const left = clamp(
    selectionRect.left + selectionRect.width / 2,
    SELECTION_ACTION_HORIZONTAL_PADDING,
    viewportWidth - SELECTION_ACTION_HORIZONTAL_PADDING,
  );

  const canPlaceAbove = selectionRect.top >= 56;
  const placement: SelectionDictionaryState["placement"] = canPlaceAbove
    ? "above"
    : "below";

  const top = canPlaceAbove
    ? clamp(
        selectionRect.top,
        SELECTION_ACTION_EDGE_PADDING,
        viewportHeight - SELECTION_ACTION_EDGE_PADDING,
      )
    : clamp(
        selectionRect.bottom,
        SELECTION_ACTION_EDGE_PADDING,
        viewportHeight - SELECTION_ACTION_EDGE_PADDING,
      );

  return {
    text: normalizedQuery,
    left,
    top,
    placement,
    prefersChinese: hasChineseCharacter,
  };
}

function clearSelection(): void {
  if (typeof window === "undefined") {
    return;
  }

  window.getSelection()?.removeAllRanges();
}

export function SelectionDictionaryAction({
  onDictionaryIntent,
}: SelectionDictionaryActionProps) {
  const [selectionState, setSelectionState] =
    useState<SelectionDictionaryState | null>(null);
  const [pinyinText, setPinyinText] = useState<string | null>(null);
  const [animateIn, setAnimateIn] = useState(false);
  const { firebaseUser } = useAuth();

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return;
    }

    let rafId: number | null = null;

    const updateFromSelection = () => {
      if (rafId != null) {
        window.cancelAnimationFrame(rafId);
      }

      rafId = window.requestAnimationFrame(() => {
        setSelectionState(getSelectionDictionaryState());
        rafId = null;
      });
    };

    const dismissAction = () => {
      setSelectionState(null);
    };

    document.addEventListener("selectionchange", updateFromSelection);
    document.addEventListener("pointerup", updateFromSelection);
    document.addEventListener("keyup", updateFromSelection);
    window.addEventListener("resize", dismissAction);
    window.addEventListener("scroll", dismissAction, true);

    return () => {
      if (rafId != null) {
        window.cancelAnimationFrame(rafId);
      }

      document.removeEventListener("selectionchange", updateFromSelection);
      document.removeEventListener("pointerup", updateFromSelection);
      document.removeEventListener("keyup", updateFromSelection);
      window.removeEventListener("resize", dismissAction);
      window.removeEventListener("scroll", dismissAction, true);
    };
  }, []);

  useEffect(() => {
    if (!selectionState || typeof window === "undefined") {
      return;
    }

    setAnimateIn(false);

    const rafId = window.requestAnimationFrame(() => {
      setAnimateIn(true);
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [selectionState]);

  if (!selectionState) {
    return pinyinText ? (
      <SelectionPinyinModal
        text={pinyinText}
        onClose={() => setPinyinText(null)}
      />
    ) : null;
  }

  const actionLabel = selectionState.prefersChinese
    ? "Search Chinese in dictionary"
    : "Search in dictionary";

  const baseTransform =
    selectionState.placement === "above"
      ? "translate(-50%, calc(-100% - 0.45rem))"
      : "translate(-50%, 0.45rem)";

  return (
    <>
      <div
        className="pointer-events-none fixed z-130 inline-flex gap-1"
        style={{
          left: `${selectionState.left}px`,
          top: `${selectionState.top}px`,
          transform: `${baseTransform} scale(${animateIn ? 1 : 0.9})`,
          opacity: animateIn ? 1 : 0,
          transition:
            "transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms ease-out",
        }}
        aria-live="polite"
        data-selection-dictionary-action="true"
      >
        {selectionState.prefersChinese ? (
          <button
            type="button"
            className="group pointer-events-auto inline-flex h-8 items-center gap-1 rounded-md border border-border/75 bg-card/95 px-2 text-xs font-semibold text-muted-foreground shadow-[0_1px_2px_rgba(15,23,42,0.08)] backdrop-blur transition-colors hover:border-primary/50 hover:text-primary"
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
            onClick={() => {
              void addMyWord(firebaseUser?.uid ?? null, selectionState.text)
                .then((added) => toast[added ? "success" : "info"](added ? "Added to My Words" : "That word is already in My Words"))
                .catch(() => toast.error("Could not add this word. Try again when you are online."));
              setSelectionState(null);
              clearSelection();
            }}
            title={`Add ${selectionState.text} to My Words`}
            aria-label={`Add ${selectionState.text} to My Words`}
          >
            <BookmarkPlus size={14} aria-hidden />
            <span className="hidden sm:inline">Add word</span>
          </button>
        ) : null}
        <button
          type="button"
          className="group pointer-events-auto inline-flex h-8 w-8 items-center justify-center rounded-md border border-border/75 bg-card/95 text-muted-foreground shadow-[0_1px_2px_rgba(15,23,42,0.08)] backdrop-blur transition-colors duration-200 hover:border-border hover:bg-muted/70 hover:text-foreground dark:hover:bg-muted/45"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onClick={() => {
            onDictionaryIntent?.();
            requestDictionaryModalOpen({ query: selectionState.text });
            setSelectionState(null);
            clearSelection();
          }}
          title={actionLabel}
          aria-label={`${actionLabel}: ${selectionState.text}`}
        >
          <BookText
            size={14}
            aria-hidden
            className="transition-opacity duration-200 group-hover:opacity-95"
          />
        </button>
        {selectionState.prefersChinese ? (
          <button
            type="button"
            className="group pointer-events-auto inline-flex h-8 w-8 items-center justify-center rounded-md border border-border/75 bg-card/95 text-muted-foreground shadow-[0_1px_2px_rgba(15,23,42,0.08)] backdrop-blur transition-colors duration-200 hover:border-border hover:bg-muted/70 hover:text-foreground dark:hover:bg-muted/45"
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
            onClick={() => {
              setPinyinText(selectionState.text);
              setSelectionState(null);
              clearSelection();
            }}
            title={`Show pinyin: ${selectionState.text}`}
            aria-label={`Show pinyin: ${selectionState.text}`}
          >
            <Languages size={14} aria-hidden />
          </button>
        ) : null}
      </div>
      {pinyinText ? (
        <SelectionPinyinModal
          text={pinyinText}
          onClose={() => setPinyinText(null)}
        />
      ) : null}
    </>
  );
}
