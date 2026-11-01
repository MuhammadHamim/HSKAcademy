import { useEffect, useLayoutEffect, useRef } from "react";
import { ChevronDown } from "lucide-react";
import type { IVocabulary } from "@repo/types";
import { gsap } from "gsap";
import { AccordionContent, AccordionItem, AccordionTrigger } from "@repo/ui";
import { AudioButton } from "./AudioButton";
import { VocabularyStrokeOrder } from "./VocabularyStrokeOrder";
import { playAudioOrTts } from "@/lib/audio";
import { toLowercasePinyin } from "@/lib/pinyin";

type VocabularyAccordionItemProps = {
  item: IVocabulary;
  showPinyin: boolean;
  showEnglish: boolean;
  isOpen: boolean;
};

export function VocabularyAccordionItem({
  item,
  showPinyin,
  showEnglish,
  isOpen,
}: VocabularyAccordionItemProps) {
  const contentContainerRef = useRef<HTMLDivElement | null>(null);
  const contentInnerRef = useRef<HTMLDivElement | null>(null);
  const chevronRef = useRef<SVGSVGElement | null>(null);
  const chevronLoopRef = useRef<gsap.core.Tween | null>(null);

  useEffect(() => {
    const chevron = chevronRef.current;

    if (!chevron) {
      return;
    }

    chevronLoopRef.current?.kill();
    chevronLoopRef.current = null;
    gsap.killTweensOf(chevron);

    if (isOpen) {
      gsap.to(chevron, {
        rotate: 180,
        y: 0,
        duration: 0.3,
        ease: "power2.out",
        overwrite: "auto",
      });

      return;
    }

    gsap.set(chevron, { rotate: 0, y: 0 });
    chevronLoopRef.current = gsap.to(chevron, {
      y: 3,
      duration: 0.55,
      ease: "sine.inOut",
      repeat: -1,
      yoyo: true,
      repeatDelay: 0.45,
    });

    return () => {
      chevronLoopRef.current?.kill();
      chevronLoopRef.current = null;
    };
  }, [isOpen]);

  useLayoutEffect(() => {
    const container = contentContainerRef.current;
    const content = contentInnerRef.current;

    if (!container || !content) {
      return;
    }

    gsap.killTweensOf(container);

    if (isOpen) {
      gsap.set(container, { display: "block", overflow: "hidden" });
      const expandedHeight = content.offsetHeight;

      gsap.fromTo(
        container,
        { height: 0, opacity: 0.74 },
        {
          height: expandedHeight,
          opacity: 1,
          duration: 0.4,
          ease: "power3.out",
          overwrite: "auto",
          onComplete: () => {
            gsap.set(container, { height: "auto", overflow: "visible" });
          },
        },
      );

      return;
    }

    const currentHeight = container.offsetHeight || content.offsetHeight;

    if (currentHeight === 0) {
      gsap.set(container, { display: "none", height: 0 });
      return;
    }

    gsap.set(container, { height: currentHeight, overflow: "hidden" });

    gsap.fromTo(
      container,
      { height: currentHeight, opacity: 1 },
      {
        height: 0,
        opacity: 0.7,
        duration: 0.34,
        ease: "power2.out",
        overwrite: "auto",
        onComplete: () => {
          gsap.set(container, { display: "none", opacity: 1 });
        },
      },
    );
  }, [isOpen]);

  return (
    <AccordionItem
      value={item._id}
      className="overflow-hidden rounded-md border border-stone-200 bg-stone-50/70 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-300 hover:bg-amber-50/70"
    >
      <div className="relative p-2">
        <AccordionTrigger className="grid w-full min-w-0 gap-1 pr-12 text-left sm:grid-cols-[1.1fr_1.1fr_1.4fr_auto] sm:items-center sm:gap-2">
          <div className="flex items-start justify-between gap-2 sm:block">
            <div className="flex items-start gap-1.5">
              <div
                className="learning-zh-contrast hanzi-text text-5xl font-normal leading-none text-foreground"
                onClick={() => {
                  void playAudioOrTts(item.audioUrl, item.titleZh);
                }}
              >
                {item.titleZh}
              </div>

              <ChevronDown
                ref={chevronRef}
                size={14}
                aria-hidden
                className="mt-0.5 shrink-0 text-amber-700"
              />
            </div>

            <span className="inline-flex w-fit rounded-md border border-stone-200 bg-white px-2 py-1 text-xs font-semibold text-stone-600 sm:hidden">
              {item.partsOfSpeech}
            </span>
          </div>

          {showPinyin ? (
            <div className="text-sm font-medium leading-snug lowercase tracking-[0.08em] text-amber-700">
              {toLowercasePinyin(item.pinyin)}
            </div>
          ) : null}

          {showEnglish ? (
            <div className="text-sm text-stone-600">{item.titleEn}</div>
          ) : null}

          <span className="hidden w-fit rounded-md border border-stone-200 bg-white px-2 py-1 text-xs font-semibold text-stone-600 sm:inline-flex">
            {item.partsOfSpeech}
          </span>
        </AccordionTrigger>

        <div className="absolute right-2 top-2 z-10 sm:top-1/2 sm:-translate-y-1/2">
          <AudioButton audioUrl={item.audioUrl} fallbackText={item.titleZh} />
        </div>
      </div>

      <AccordionContent
        forceMount
        ref={contentContainerRef}
        className="overflow-hidden border-t border-stone-200 bg-white/70"
      >
        <div ref={contentInnerRef} className="p-2 sm:p-3">
          <VocabularyStrokeOrder
            word={item.titleZh}
            pinyin={item.pinyin}
            isVisible={isOpen}
          />
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}
