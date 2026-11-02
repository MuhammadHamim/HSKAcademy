import {
  Children,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { CheckCircle2, CircleX } from "lucide-react";
import {
  LocalizedTextStack as BaseLocalizedTextStack,
  type LocalizedTextLineProps,
  type LocalizedTextStackProps,
} from "../LocalizedTextStack";
import { toLowercasePinyin } from "@/lib/pinyin";
import { useExamModeStore } from "@/stores/examMode.store";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
import { SmartPinyinText } from "../SmartPinyinText";

export type { LocalizedTextLineProps, LocalizedTextStackProps };

type ClassValue = string | false | null | undefined;

function joinClasses(...values: ClassValue[]): string {
  return values.filter(Boolean).join(" ");
}

const HANZI_CHARACTER_PATTERN = /[\u3400-\u9fff\uf900-\ufaff]/;

function containsHanziCharacter(value: string): boolean {
  return HANZI_CHARACTER_PATTERN.test(value);
}

const TAILWIND_TEXT_AT_LEAST_2XL_PATTERN =
  /\btext-(?:2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl)\b/;
const ARBITRARY_TEXT_SIZE_PATTERN = /\btext-\[([^\]]+)\]\b/g;

function parseSizeToPixels(value: string): number | null {
  const normalized = value.trim().toLowerCase();

  const pxMatch = normalized.match(/^(-?\d*\.?\d+)px$/);
  if (pxMatch) {
    return Number(pxMatch[1]);
  }

  const remMatch = normalized.match(/^(-?\d*\.?\d+)rem$/);
  if (remMatch) {
    return Number(remMatch[1]) * 16;
  }

  const emMatch = normalized.match(/^(-?\d*\.?\d+)em$/);
  if (emMatch) {
    return Number(emMatch[1]) * 16;
  }

  const numberMatch = normalized.match(/^(-?\d*\.?\d+)$/);
  if (numberMatch) {
    return Number(numberMatch[1]);
  }

  return null;
}

function hasAtLeast2xlTextSize(className: string): boolean {
  if (TAILWIND_TEXT_AT_LEAST_2XL_PATTERN.test(className)) {
    return true;
  }

  const arbitrarySizeMatches = className.matchAll(ARBITRARY_TEXT_SIZE_PATTERN);
  for (const match of arbitrarySizeMatches) {
    const rawValue = match[1] ?? "";
    if (rawValue.trim().startsWith("clamp(")) {
      return true;
    }

    const pixelValue = parseSizeToPixels(rawValue);
    if (pixelValue !== null && pixelValue >= 24) {
      return true;
    }
  }

  return false;
}

const SECONDARY_TEXT_SIZE_TOKEN_PATTERN =
  /\b(?:text-xs|text-sm|text-\[11px\])\b/g;
const TEXT_COLOR_TOKEN_PATTERN =
  /\b(?:dark:)?text-(?:[a-z]+-(?:50|100|200|300|400|500|600|700|800|900|950)|foreground|muted-foreground)\b/g;
const HAS_TEXT_COLOR_TOKEN_PATTERN =
  /\b(?:dark:)?text-(?:[a-z]+-(?:50|100|200|300|400|500|600|700|800|900|950)|foreground|muted-foreground)\b/;

function enforceExerciseChineseTypography(className?: string): string {
  const resolved = className?.trim() ?? "";
  const hasAtLeast2xl = hasAtLeast2xlTextSize(resolved);
  const hasColorToken = HAS_TEXT_COLOR_TOKEN_PATTERN.test(resolved);

  return joinClasses(
    "hanzi-text select-text",
    resolved,
    "font-medium !leading-[1.7]",
    hasColorToken ? undefined : "text-stone-900 dark:text-foreground",
    hasAtLeast2xl ? undefined : "text-[1.625rem]",
  );
}

function stripSecondaryTextSizeTokens(className: string): string {
  return className
    .replace(SECONDARY_TEXT_SIZE_TOKEN_PATTERN, "")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTextColorTokens(className: string): string {
  return className
    .replace(TEXT_COLOR_TOKEN_PATTERN, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeExercisePinyinClassName(className?: string): string {
  const resolved = className?.trim() ?? "";
  if (!resolved) {
    return "";
  }

  return stripTextColorTokens(stripSecondaryTextSizeTokens(resolved));
}

function normalizeExerciseEnglishClassName(className?: string): string {
  const resolved = className?.trim() ?? "";
  if (!resolved) {
    return "";
  }

  return stripTextColorTokens(stripSecondaryTextSizeTokens(resolved));
}

function enforceExercisePinyinTypography(className?: string): string {
  return joinClasses(
    "text-sm font-semibold tracking-[0.02em] leading-snug text-sky-700 dark:text-sky-300 sm:text-[15px] sm:leading-relaxed",
    normalizeExercisePinyinClassName(className),
  );
}

function enforceExerciseEnglishTypography(className?: string): string {
  return joinClasses(
    "text-[13px] font-normal italic leading-snug text-slate-700 dark:text-slate-300 sm:text-sm sm:leading-relaxed",
    normalizeExerciseEnglishClassName(className),
  );
}

type LocalizedTextStackComposeProps = Extract<
  LocalizedTextStackProps,
  { children: ReactNode }
>;

type LocalizedTextStackLegacyProps = Exclude<
  LocalizedTextStackProps,
  LocalizedTextStackComposeProps
>;

function isComposeProps(
  props: LocalizedTextStackProps,
): props is LocalizedTextStackComposeProps {
  return "children" in props;
}

function prepareExerciseLocalizedChildren(children: ReactNode): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement(child)) return child;

    if (child.type === Fragment) {
      return prepareExerciseLocalizedChildren(
        (child.props as { children?: ReactNode }).children,
      );
    }

    if (child.type === ExerciseLocalizedTextPinyin) {
      const props = child.props as LocalizedTextLineProps;
      return (
        <BaseLocalizedTextStack.Pinyin
          {...props}
          className={enforceExercisePinyinTypography(props.className)}
        />
      );
    }

    return child;
  });
}

function ExerciseLocalizedTextStack(
  props: LocalizedTextStackProps,
): ReactElement {
  if (isComposeProps(props)) {
    const { className, ...rest } = props;
    return (
      <BaseLocalizedTextStack
        {...rest}
        className={joinClasses("space-y-0", className)}
      >
        {prepareExerciseLocalizedChildren(props.children)}
      </BaseLocalizedTextStack>
    );
  }

  const {
    primary,
    secondaryLines,
    primaryAs,
    primaryClassName,
    secondaryClassName,
    containerClassName,
    beforeSecondary,
  } = props as LocalizedTextStackLegacyProps;

  const [pinyinLine, englishLine, ...extraLines] = secondaryLines ?? [];

  return (
    <BaseLocalizedTextStack
      className={joinClasses("space-y-0", containerClassName)}
    >
      <BaseLocalizedTextStack.Chinese
        as={primaryAs}
        className={enforceExerciseChineseTypography(primaryClassName)}
      >
        {primary}
      </BaseLocalizedTextStack.Chinese>

      {beforeSecondary}

      <BaseLocalizedTextStack.Pinyin
        className={enforceExercisePinyinTypography(secondaryClassName)}
      >
        {pinyinLine}
      </BaseLocalizedTextStack.Pinyin>

      <BaseLocalizedTextStack.English
        className={enforceExerciseEnglishTypography(secondaryClassName)}
      >
        {englishLine}
      </BaseLocalizedTextStack.English>

      {extraLines.map((line, index) => (
        <BaseLocalizedTextStack.English
          key={`extra:${index}:${line ?? ""}`}
          className={enforceExerciseEnglishTypography(secondaryClassName)}
        >
          {line}
        </BaseLocalizedTextStack.English>
      ))}
    </BaseLocalizedTextStack>
  );
}

type ExerciseLocalizedTextStackComponent = {
  (props: LocalizedTextStackProps): ReactElement;
  Chinese: (props: LocalizedTextLineProps) => ReactElement | null;
  Pinyin: (props: LocalizedTextLineProps) => ReactElement | null;
  English: (props: LocalizedTextLineProps) => ReactElement | null;
};

export const LocalizedTextStack = Object.assign(ExerciseLocalizedTextStack, {
  Chinese: (props: LocalizedTextLineProps) => (
    <BaseLocalizedTextStack.Chinese
      {...props}
      className={enforceExerciseChineseTypography(props.className)}
    />
  ),
  Pinyin: ExerciseLocalizedTextPinyin,
  English: (props: LocalizedTextLineProps) => (
    <BaseLocalizedTextStack.English
      {...props}
      className={enforceExerciseEnglishTypography(props.className)}
    />
  ),
}) as ExerciseLocalizedTextStackComponent;

function ExerciseLocalizedTextPinyin(props: LocalizedTextLineProps) {
  return (
    <BaseLocalizedTextStack.Pinyin
      {...props}
      className={enforceExercisePinyinTypography(props.className)}
    />
  );
}

export type VisibilityToggleItem = {
  id: string;
  label: string;
  checked: boolean;
  onChange: (nextChecked: boolean) => void;
};

type PracticeHeaderProps = {
  title: string;
  subtitle?: string;
  toggles: VisibilityToggleItem[];
  showToggleRow?: boolean;
  rootClassName?: string;
  infoClassName?: string;
  titleClassName?: string;
  subtitleClassName?: string;
  togglesClassName?: string;
  toggleLabelClassName?: string;
  toggleInputClassName?: string;
};

const DEFAULT_HEADER_ROOT_CLASS =
  "grid gap-1 md:flex md:flex-wrap md:items-start md:justify-between md:gap-1";
const DEFAULT_INFO_CLASS = "grid gap-0";
const DEFAULT_TITLE_CLASS =
  "text-[15px] font-black tracking-tight text-stone-900 dark:text-foreground leading-snug";
const DEFAULT_SUBTITLE_CLASS =
  "text-xs text-stone-600 dark:text-muted-foreground leading-relaxed";
const DEFAULT_TOGGLES_CLASS =
  "flex flex-wrap items-center gap-1.5 rounded-md border border-stone-200/90 bg-white/95 p-1.5 text-xs font-semibold shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/88 dark:border-border dark:bg-card/95 dark:supports-[backdrop-filter]:bg-card/88";
const DEFAULT_TOGGLE_LABEL_CLASS =
  "inline-flex min-h-7 select-none items-center gap-1.5 rounded-md border border-stone-200 bg-stone-100 px-2 py-1 text-xs font-semibold text-stone-700 transition-colors hover:border-primary/35 hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 dark:border-border dark:bg-muted dark:text-foreground dark:hover:border-primary/45 dark:hover:bg-primary/16 dark:hover:text-primary-foreground";
const DEFAULT_TOGGLE_INPUT_CLASS =
  "inline-flex h-3 w-3 items-center justify-center rounded-sm border text-[9px] leading-none";

function withPreservedWindowScroll(action: () => void): void {
  if (typeof window === "undefined") {
    action();
    return;
  }

  const initialX = window.scrollX;
  const initialY = window.scrollY;

  action();

  const restoreScroll = () => {
    if (
      Math.abs(window.scrollX - initialX) > 1 ||
      Math.abs(window.scrollY - initialY) > 1
    ) {
      window.scrollTo(initialX, initialY);
    }
  };

  window.requestAnimationFrame(() => {
    restoreScroll();
    window.requestAnimationFrame(restoreScroll);
  });

  window.setTimeout(restoreScroll, 0);
}

export function PracticeHeader({
  title,
  subtitle,
  toggles,
  showToggleRow = false,
  rootClassName,
  infoClassName,
  titleClassName,
  subtitleClassName,
  togglesClassName,
  toggleLabelClassName,
  toggleInputClassName,
}: PracticeHeaderProps) {
  const examModeActive = useExamModeStore((state) => state.active);
  return (
    <div className={joinClasses(DEFAULT_HEADER_ROOT_CLASS, rootClassName)}>
      <div className={joinClasses(DEFAULT_INFO_CLASS, infoClassName)}>
        <h4 className={joinClasses(DEFAULT_TITLE_CLASS, titleClassName)}>
          {title}
        </h4>
        {subtitle ? (
          <p className={joinClasses(DEFAULT_SUBTITLE_CLASS, subtitleClassName)}>
            {subtitle}
          </p>
        ) : null}
      </div>

      {!examModeActive && showToggleRow && toggles.length > 0 ? (
        <div className={joinClasses(DEFAULT_TOGGLES_CLASS, togglesClassName)}>
          {toggles.map((toggle) => (
            <button
              type="button"
              key={toggle.id}
              className={joinClasses(
                DEFAULT_TOGGLE_LABEL_CLASS,
                toggle.checked
                  ? "border-primary/45 bg-primary/12 text-primary dark:border-primary/55 dark:bg-primary/22 dark:text-primary-foreground"
                  : "",
                toggleLabelClassName,
              )}
              aria-pressed={toggle.checked}
              onMouseDown={(event) => {
                event.preventDefault();
              }}
              onPointerDown={(event) => {
                event.preventDefault();
              }}
              onClick={() => {
                withPreservedWindowScroll(() => {
                  toggle.onChange(!toggle.checked);
                });
              }}
            >
              <span
                aria-hidden="true"
                className={joinClasses(
                  DEFAULT_TOGGLE_INPUT_CLASS,
                  toggle.checked
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-stone-400 bg-white text-transparent dark:border-stone-500 dark:bg-stone-900",
                  toggleInputClassName,
                )}
              >
                {toggle.checked ? "✓" : ""}
              </span>
              {toggle.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

type PracticeChoiceOptionCardProps = {
  id: string;
  primary: string;
  secondaryLines?: string[];
  themeClass: string;
  selected?: boolean;
  onSelect?: () => void;
  cardClassName?: string;
  primaryClassName?: string;
  secondaryClassName?: string;
  watermarkClassName?: string;
};

export function PracticeChoiceOptionCard({
  id,
  primary,
  secondaryLines,
  themeClass,
  selected = false,
  onSelect,
  cardClassName,
  primaryClassName,
  secondaryClassName,
  watermarkClassName,
}: PracticeChoiceOptionCardProps) {
  const renderPrimaryAsHanzi = containsHanziCharacter(primary);
  const toneColors = useLessonPreferencesStore((state) => state.toneColors);
  const pinyinText = secondaryLines?.[0];
  const showPinyin = Boolean(pinyinText?.trim());

  const resolvedCardClassName = joinClasses(
    "relative grid select-text gap-0 rounded-md border p-1.5 pr-10 text-left transition",
    selected
      ? themeClass
      : "border-stone-200 bg-white dark:border-border dark:bg-card",
    selected ? "ring-2 ring-white/80 dark:ring-slate-950/75" : "",
    onSelect
      ? selected
        ? "hover:brightness-95"
        : "hover:-translate-y-0.5 hover:border-primary/50 hover:bg-primary/5 hover:shadow-md hover:shadow-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 dark:hover:border-primary/55 dark:hover:bg-primary/12"
      : "",
    cardClassName,
  );

  const content = (
    <>
      <div className="pointer-events-none absolute inset-y-0 right-1.5 flex items-center">
        <span
          className={joinClasses(
            "text-xl font-black tracking-tight",
            selected
              ? "text-stone-500 dark:text-muted-foreground"
              : "text-stone-500 dark:text-muted-foreground/80",
            watermarkClassName,
          )}
        >
          {id}
        </span>
      </div>

      <LocalizedTextStack className="space-y-0">
        {renderPrimaryAsHanzi ? (
          <p
            className={joinClasses(
              "hanzi-text wrap-break-word text-base font-black leading-tight text-stone-900 dark:text-foreground",
              primaryClassName,
            )}
          >
            <SmartPinyinText
              chinese={primary}
              pinyinText={pinyinText}
              showPinyin={showPinyin}
              toneColors={toneColors}
            />
          </p>
        ) : (
          <p
            className={joinClasses(
              "text-base font-black leading-tight text-stone-900 dark:text-foreground",
              primaryClassName,
            )}
          >
            {primary}
          </p>
        )}

        {(secondaryLines ?? []).map((line, index) =>
          index === 0 ? (
            <LocalizedTextStack.Pinyin
              key={`pinyin:${id}:${index}`}
              className={joinClasses(
                "text-[10px] leading-tight text-stone-700 dark:text-muted-foreground",
                secondaryClassName,
              )}
            >
              {line}
            </LocalizedTextStack.Pinyin>
          ) : (
            <LocalizedTextStack.English
              key={`english:${id}:${index}`}
              className={joinClasses(
                "text-[10px] leading-tight text-stone-700 dark:text-muted-foreground",
                secondaryClassName,
              )}
            >
              {line}
            </LocalizedTextStack.English>
          ),
        )}
      </LocalizedTextStack>
    </>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        className={resolvedCardClassName}
        data-exercise-answer-selected={selected ? "true" : undefined}
        onClick={onSelect}
      >
        {content}
      </button>
    );
  }

  return <article className={resolvedCardClassName}>{content}</article>;
}

type ChoiceBadgeProps = {
  id: string;
  className?: string;
};

type QuestionNumberBadgeProps = {
  questionNumber: number | string;
  className?: string;
};

type InlineQuestionLabelProps = {
  questionNumber: number | string;
  className?: string;
  contentClassName?: string;
  status?: "unanswered" | "answered" | "correct" | "wrong";
  children: ReactNode;
};

const DEFAULT_CHOICE_BADGE_CLASS =
  "inline-flex rounded border border-stone-300 bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700 dark:border-border dark:bg-muted/50 dark:text-muted-foreground";

const QUESTION_NUMBER_BADGE_CLASS =
  "inline-flex h-5 w-fit min-w-8 items-center justify-center rounded-md border border-emerald-400/85 bg-transparent px-1.5 text-[10px] font-semibold leading-none text-emerald-700 dark:border-emerald-500/75 dark:text-emerald-300";
const INLINE_QUESTION_LABEL_CLASS =
  "flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:items-start sm:gap-2";
const INLINE_QUESTION_LABEL_CONTENT_CLASS = "min-w-0 w-full sm:flex-1";

export function ChoiceBadge({ id, className }: ChoiceBadgeProps) {
  return (
    <span className={joinClasses(DEFAULT_CHOICE_BADGE_CLASS, className)}>
      {id}
    </span>
  );
}

export function QuestionNumberBadge({
  questionNumber,
  className,
}: QuestionNumberBadgeProps) {
  const resolvedNumber = String(questionNumber).trim() || "-";

  return (
    <span className={joinClasses(QUESTION_NUMBER_BADGE_CLASS, className)}>
      Q{resolvedNumber}
    </span>
  );
}

export function InlineQuestionLabel({
  questionNumber,
  className,
  contentClassName,
  status,
  children,
}: InlineQuestionLabelProps) {
  return (
    <div className={joinClasses(INLINE_QUESTION_LABEL_CLASS, className)}>
      <QuestionNumberBadge questionNumber={questionNumber} />
      <div
        className={joinClasses(
          INLINE_QUESTION_LABEL_CONTENT_CLASS,
          contentClassName,
        )}
      >
        {children}
      </div>
      {status ? (
        <span
          className={joinClasses(
            "text-xs font-semibold sm:pt-1",
            status === "correct"
              ? "text-emerald-700 dark:text-emerald-300"
              : status === "wrong"
                ? "text-red-700 dark:text-red-300"
                : status === "answered"
                  ? "text-primary"
                  : "text-stone-500 dark:text-muted-foreground",
          )}
        >
          {status === "correct"
            ? "Correct"
            : status === "wrong"
              ? "Needs review"
              : status === "answered"
                ? "Answered"
                : "Not answered"}
        </span>
      ) : null}
    </div>
  );
}

export type PracticeResultWatermarkState = "correct" | "wrong" | "neutral";

type PracticeResultWatermarkProps = {
  visible: boolean;
  state: PracticeResultWatermarkState;
  className?: string;
};

export function PracticeResultWatermark({
  visible,
  state,
  className,
}: PracticeResultWatermarkProps) {
  if (!visible || state === "neutral") {
    return null;
  }

  const isCorrect = state === "correct";

  return (
    <div
      className={joinClasses(
        "pointer-events-none absolute inset-y-0 right-2 z-10 flex items-center justify-end",
        className,
      )}
    >
      <span
        aria-hidden
        className={joinClasses(
          "inline-flex h-12 w-12 items-center justify-center rounded-full border shadow-sm",
          isCorrect
            ? "border-emerald-300 bg-emerald-100/85 text-emerald-700 dark:border-[#67E8F9]/60 dark:bg-[#67E8F9]/18 dark:text-[#67E8F9]"
            : "border-red-300 bg-red-100/85 text-red-700 dark:border-[#E71225]/60 dark:bg-[#E71225]/20 dark:text-[#E71225]",
        )}
      >
        {isCorrect ? (
          <CheckCircle2 size={34} strokeWidth={2.75} />
        ) : (
          <CircleX size={34} strokeWidth={2.75} />
        )}
      </span>
      <span className="sr-only">{isCorrect ? "Correct" : "Wrong"}</span>
    </div>
  );
}

export function combineClasses(...values: ClassValue[]): string {
  return joinClasses(...values);
}

export type PracticePairTheme = {
  row: string;
  badge: string;
  option: string;
  optionBadge: string;
};

const PRACTICE_PAIR_THEMES: PracticePairTheme[] = [
  {
    row: "bg-emerald-100/80 border-emerald-400 dark:bg-[#00A676]/18 dark:border-[#00A676]/52",
    badge:
      "bg-emerald-200 border-emerald-500 text-emerald-900 dark:bg-[#00A676]/28 dark:border-[#00A676]/62 dark:text-[#67E8F9]",
    option:
      "bg-emerald-100/80 border-emerald-400 dark:bg-[#00A676]/18 dark:border-[#00A676]/52",
    optionBadge:
      "bg-emerald-200 border-emerald-500 text-emerald-900 dark:bg-[#00A676]/28 dark:border-[#00A676]/62 dark:text-[#67E8F9]",
  },
  {
    row: "bg-blue-100/80 border-blue-400 dark:bg-[#3366FF]/18 dark:border-[#3366FF]/55",
    badge:
      "bg-blue-200 border-blue-500 text-blue-900 dark:bg-[#3366FF]/28 dark:border-[#3366FF]/62 dark:text-[#1DA1F2]",
    option:
      "bg-blue-100/80 border-blue-400 dark:bg-[#3366FF]/18 dark:border-[#3366FF]/55",
    optionBadge:
      "bg-blue-200 border-blue-500 text-blue-900 dark:bg-[#3366FF]/28 dark:border-[#3366FF]/62 dark:text-[#1DA1F2]",
  },
  {
    row: "bg-amber-100/80 border-amber-400 dark:bg-[#FFBB00]/18 dark:border-[#FFBB00]/55",
    badge:
      "bg-amber-200 border-amber-500 text-amber-900 dark:bg-[#FFBB00]/28 dark:border-[#FFBB00]/62 dark:text-[#BFDBFE]",
    option:
      "bg-amber-100/80 border-amber-400 dark:bg-[#FFBB00]/18 dark:border-[#FFBB00]/55",
    optionBadge:
      "bg-amber-200 border-amber-500 text-amber-900 dark:bg-[#FFBB00]/28 dark:border-[#FFBB00]/62 dark:text-[#BFDBFE]",
  },
  {
    row: "bg-indigo-100/80 border-indigo-400 dark:bg-[#64748B]/18 dark:border-[#00B7C2]/55",
    badge:
      "bg-indigo-200 border-indigo-500 text-indigo-900 dark:bg-[#64748B]/28 dark:border-[#00B7C2]/62 dark:text-[#00B7C2]",
    option:
      "bg-indigo-100/80 border-indigo-400 dark:bg-[#64748B]/18 dark:border-[#00B7C2]/55",
    optionBadge:
      "bg-indigo-200 border-indigo-500 text-indigo-900 dark:bg-[#64748B]/28 dark:border-[#00B7C2]/62 dark:text-[#00B7C2]",
  },
  {
    row: "bg-orange-100/80 border-orange-400 dark:bg-[#BFDBFE]/16 dark:border-[#BFDBFE]/58",
    badge:
      "bg-orange-200 border-orange-500 text-orange-900 dark:bg-[#BFDBFE]/24 dark:border-[#BFDBFE]/62 dark:text-[#BFDBFE]",
    option:
      "bg-orange-100/80 border-orange-400 dark:bg-[#BFDBFE]/16 dark:border-[#BFDBFE]/58",
    optionBadge:
      "bg-orange-200 border-orange-500 text-orange-900 dark:bg-[#BFDBFE]/24 dark:border-[#BFDBFE]/62 dark:text-[#BFDBFE]",
  },
  {
    row: "bg-cyan-100/80 border-cyan-400 dark:bg-[#1DA1F2]/18 dark:border-[#1DA1F2]/55",
    badge:
      "bg-cyan-200 border-cyan-500 text-cyan-900 dark:bg-[#1DA1F2]/28 dark:border-[#1DA1F2]/62 dark:text-[#1DA1F2]",
    option:
      "bg-cyan-100/80 border-cyan-400 dark:bg-[#1DA1F2]/18 dark:border-[#1DA1F2]/55",
    optionBadge:
      "bg-cyan-200 border-cyan-500 text-cyan-900 dark:bg-[#1DA1F2]/28 dark:border-[#1DA1F2]/62 dark:text-[#1DA1F2]",
  },
];

export const PRACTICE_EXAMPLE_THEME: PracticePairTheme = {
  row: "bg-gradient-to-r from-sky-50 via-white to-blue-50 border-sky-200 text-stone-900 dark:from-[#2A0016] dark:via-[#1E0013] dark:to-[#160011] dark:border-[#E11D48] dark:text-[#FCE7F3]",
  badge:
    "bg-blue-100 border-blue-300 text-blue-700 dark:bg-[#3F0023] dark:border-[#E11D48] dark:text-[#FBCFE8]",
  option:
    "bg-blue-50 border-blue-200 text-blue-900 dark:bg-[#0B1120] dark:border-[#4338CA] dark:text-[#F3F4F6] dark:[&_p]:!text-[#F3F4F6] dark:[&_span]:!text-[#CBD5E1]",
  optionBadge:
    "bg-sky-100 border-sky-300 text-sky-700 dark:bg-[#1F2937] dark:border-[#4F46E5] dark:text-[#E0E7FF]",
};

export function getPracticePairTheme(index: number): PracticePairTheme {
  const resolved = PRACTICE_PAIR_THEMES[index % PRACTICE_PAIR_THEMES.length];
  if (resolved) {
    return resolved;
  }

  return PRACTICE_EXAMPLE_THEME;
}

type SecondaryLineArgs = {
  showPinyin: boolean;
  showEnglish: boolean;
  pinyin?: string;
  english?: string;
};

export function resolveSecondaryLines({
  showPinyin,
  showEnglish,
  pinyin,
  english,
}: SecondaryLineArgs): string[] {
  const trimmedPinyin = showPinyin ? toLowercasePinyin(pinyin) : "";
  const trimmedEnglish = showEnglish ? english?.trim() : undefined;

  if (!trimmedPinyin && !trimmedEnglish) {
    return [];
  }

  // Keep fixed slots so line identity is stable when only one language is visible.
  return [trimmedPinyin, trimmedEnglish ?? ""];
}
