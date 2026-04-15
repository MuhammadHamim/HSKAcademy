import { useEffect, useRef, useState } from "react";
import { BookOpenText } from "lucide-react";
import { gsap } from "gsap";
import { Accordion } from "@repo/ui";
import type { IVocabulary } from "@repo/types";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
import { ContentVisibilityToggles } from "@/features/lesson/components/ContentVisibilityToggles";
import { VocabularyAccordionItem } from "@/features/lesson/components/VocabularyAccordionItem";
import { CompactPagination } from "./CompactPagination";

type VocabGymVocabularyListProps = {
  items: IVocabulary[];
  totalCount: number;
  page: number;
  totalPages: number;
  pageStart: number;
  pageEnd: number;
  pageSize: number;
  pageSizeOptions: readonly number[];
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextPageSize: number) => void;
};

export function VocabGymVocabularyList({
  items,
  totalCount,
  page,
  totalPages,
  pageStart,
  pageEnd,
  pageSize,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
}: VocabGymVocabularyListProps) {
  const [openItems, setOpenItems] = useState<string[]>([]);
  const listBodyRef = useRef<HTMLDivElement | null>(null);
  const showPinyin = useLessonPreferencesStore((state) => state.showPinyin);
  const showEnglish = useLessonPreferencesStore((state) => state.showEnglish);

  useEffect(() => {
    const visibleIds = new Set(items.map((item) => item._id));

    setOpenItems((previous) => {
      const next = previous.filter((id) => visibleIds.has(id));
      return next.length === previous.length ? previous : next;
    });
  }, [items]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      window.matchMedia("(max-width: 767px)").matches
    ) {
      return;
    }

    const container = listBodyRef.current;
    if (!container) {
      return;
    }

    const rows = container.querySelectorAll<HTMLElement>("[data-vocab-row]");
    if (rows.length < 1) {
      return;
    }

    const animationTargets =
      rows.length > 14 ? Array.from(rows).slice(0, 14) : Array.from(rows);

    if (animationTargets.length < 1) {
      return;
    }

    gsap.fromTo(
      animationTargets,
      { opacity: 0, y: 12 },
      {
        opacity: 1,
        y: 0,
        duration: 0.34,
        stagger: 0.035,
        ease: "power2.out",
        clearProps: "opacity,transform",
      },
    );
  }, [items, page, pageSize]);

  return (
    <div className="grid min-w-0 gap-2.5 [overflow-anchor:none]">
      {/* Header with pagination info and toggles */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {totalCount} total matches
        </p>
        <ContentVisibilityToggles compact />
      </div>

      {/* Main content */}
      {items.length < 1 ? (
        <div className="grid place-items-center gap-2 rounded-md border border-dashed border-border bg-muted/20 px-4 py-8 text-center">
          <BookOpenText
            size={18}
            aria-hidden
            className="text-muted-foreground"
          />
          <p className="text-sm text-muted-foreground">
            No vocabulary matches current filters.
          </p>
        </div>
      ) : (
        <div ref={listBodyRef} className="grid min-w-0 gap-2">
          <Accordion
            type="multiple"
            value={openItems}
            onValueChange={setOpenItems}
            className="grid gap-2"
          >
            {items.map((item) => (
              <div
                key={item._id}
                data-vocab-row
                className="[content-visibility:auto] [contain-intrinsic-size:220px]"
              >
                <VocabularyAccordionItem
                  item={item}
                  showPinyin={showPinyin}
                  showEnglish={showEnglish}
                  isOpen={openItems.includes(item._id)}
                />
              </div>
            ))}
          </Accordion>
        </div>
      )}

      {/* Compact pagination */}
      <CompactPagination
        page={page}
        totalPages={totalPages}
        pageStart={pageStart}
        pageEnd={pageEnd}
        totalCount={totalCount}
        pageSize={pageSize}
        pageSizeOptions={pageSizeOptions}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
}
