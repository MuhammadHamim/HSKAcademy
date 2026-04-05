import type { ReactElement, ReactNode } from "react";
import { CheckCircle2, CircleX } from "lucide-react";
import {
  LocalizedTextStack as BaseLocalizedTextStack,
  type LocalizedTextLineProps,
  type LocalizedTextStackProps,
} from "../LocalizedTextStack";

export type { LocalizedTextLineProps, LocalizedTextStackProps };

type ClassValue = string | false | null | undefined;

function joinClasses(...values: ClassValue[]): string {
  return values.filter(Boolean).join(" ");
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

function enforceExerciseChineseTypography(className?: string): string {
  const resolved = className?.trim() ?? "";
  const hasAtLeast2xl = hasAtLeast2xlTextSize(resolved);

  return joinClasses(
    resolved,
    "font-medium",
    hasAtLeast2xl ? undefined : "text-2xl",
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

function ExerciseLocalizedTextStack(
  props: LocalizedTextStackProps,
): ReactElement {
  if (isComposeProps(props)) {
    return <BaseLocalizedTextStack {...props} />;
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
    <BaseLocalizedTextStack className={containerClassName}>
      <BaseLocalizedTextStack.Chinese
        as={primaryAs}
        className={enforceExerciseChineseTypography(primaryClassName)}
      >
        {primary}
      </BaseLocalizedTextStack.Chinese>

      {beforeSecondary}

      <BaseLocalizedTextStack.Pinyin className={secondaryClassName}>
        {pinyinLine}
      </BaseLocalizedTextStack.Pinyin>

      <BaseLocalizedTextStack.English className={secondaryClassName}>
        {englishLine}
      </BaseLocalizedTextStack.English>

      {extraLines.map((line, index) => (
        <BaseLocalizedTextStack.English
          key={`extra:${index}:${line ?? ""}`}
          className={secondaryClassName}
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
  Pinyin: BaseLocalizedTextStack.Pinyin,
  English: BaseLocalizedTextStack.English,
}) as ExerciseLocalizedTextStackComponent;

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
  rootClassName?: string;
  infoClassName?: string;
  titleClassName?: string;
  subtitleClassName?: string;
  togglesClassName?: string;
  toggleLabelClassName?: string;
  toggleInputClassName?: string;
};

const DEFAULT_HEADER_ROOT_CLASS =
  "sticky top-[4.25rem] z-10 self-start flex flex-wrap items-start justify-between gap-2 rounded-md border border-stone-200/90 bg-white/95 p-2 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/85";
const DEFAULT_INFO_CLASS = "grid gap-1";
const DEFAULT_TITLE_CLASS =
  "text-base font-black tracking-tight text-stone-900";
const DEFAULT_SUBTITLE_CLASS = "text-xs text-stone-600";
const DEFAULT_TOGGLES_CLASS =
  "flex flex-wrap items-center gap-2 text-xs font-semibold";
const DEFAULT_TOGGLE_LABEL_CLASS =
  "inline-flex cursor-pointer select-none items-center gap-1 rounded-md border border-stone-200 bg-stone-100 px-2 py-1 text-stone-700";
const DEFAULT_TOGGLE_INPUT_CLASS = "cursor-pointer accent-red-600";

export function PracticeHeader({
  title,
  subtitle,
  toggles,
  rootClassName,
  infoClassName,
  titleClassName,
  subtitleClassName,
  togglesClassName,
  toggleLabelClassName,
  toggleInputClassName,
}: PracticeHeaderProps) {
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

      <div className={joinClasses(DEFAULT_TOGGLES_CLASS, togglesClassName)}>
        {toggles.map((toggle) => (
          <label
            key={toggle.id}
            className={joinClasses(
              DEFAULT_TOGGLE_LABEL_CLASS,
              toggleLabelClassName,
            )}
          >
            <input
              className={joinClasses(
                DEFAULT_TOGGLE_INPUT_CLASS,
                toggleInputClassName,
              )}
              type="checkbox"
              checked={toggle.checked}
              onChange={(event) => toggle.onChange(event.target.checked)}
            />
            {toggle.label}
          </label>
        ))}
      </div>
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
  const resolvedCardClassName = joinClasses(
    "relative grid gap-0 rounded-md border p-2.5 pr-14 text-left transition",
    selected ? themeClass : "border-stone-200 bg-white",
    selected ? "ring-2 ring-white/80" : "",
    onSelect
      ? selected
        ? "hover:brightness-95"
        : "hover:border-red-200 hover:bg-red-50"
      : "",
    cardClassName,
  );

  const content = (
    <>
      <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
        <span
          className={joinClasses(
            "text-2xl font-black tracking-tight",
            selected ? "text-stone-500" : "text-stone-400",
            watermarkClassName,
          )}
        >
          {id}
        </span>
      </div>

      <LocalizedTextStack
        primary={primary}
        secondaryLines={secondaryLines}
        containerClassName="space-y-0.5"
        primaryClassName={joinClasses(
          "text-base font-black leading-tight text-stone-900",
          primaryClassName,
        )}
        secondaryClassName={joinClasses(
          "text-[11px] leading-snug text-stone-700",
          secondaryClassName,
        )}
      />
    </>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        className={resolvedCardClassName}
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

const DEFAULT_CHOICE_BADGE_CLASS =
  "inline-flex rounded border border-stone-300 bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700";

export function ChoiceBadge({ id, className }: ChoiceBadgeProps) {
  return (
    <span className={joinClasses(DEFAULT_CHOICE_BADGE_CLASS, className)}>
      {id}
    </span>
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
            ? "border-emerald-300 bg-emerald-100/85 text-emerald-700"
            : "border-rose-300 bg-rose-100/85 text-rose-700",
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
    row: "bg-emerald-100/80 border-emerald-400",
    badge: "bg-emerald-200 border-emerald-500 text-emerald-900",
    option: "bg-emerald-100/80 border-emerald-400",
    optionBadge: "bg-emerald-200 border-emerald-500 text-emerald-900",
  },
  {
    row: "bg-blue-100/80 border-blue-400",
    badge: "bg-blue-200 border-blue-500 text-blue-900",
    option: "bg-blue-100/80 border-blue-400",
    optionBadge: "bg-blue-200 border-blue-500 text-blue-900",
  },
  {
    row: "bg-amber-100/80 border-amber-400",
    badge: "bg-amber-200 border-amber-500 text-amber-900",
    option: "bg-amber-100/80 border-amber-400",
    optionBadge: "bg-amber-200 border-amber-500 text-amber-900",
  },
  {
    row: "bg-indigo-100/80 border-indigo-400",
    badge: "bg-indigo-200 border-indigo-500 text-indigo-900",
    option: "bg-indigo-100/80 border-indigo-400",
    optionBadge: "bg-indigo-200 border-indigo-500 text-indigo-900",
  },
  {
    row: "bg-rose-100/80 border-rose-400",
    badge: "bg-rose-200 border-rose-500 text-rose-900",
    option: "bg-rose-100/80 border-rose-400",
    optionBadge: "bg-rose-200 border-rose-500 text-rose-900",
  },
  {
    row: "bg-cyan-100/80 border-cyan-400",
    badge: "bg-cyan-200 border-cyan-500 text-cyan-900",
    option: "bg-cyan-100/80 border-cyan-400",
    optionBadge: "bg-cyan-200 border-cyan-500 text-cyan-900",
  },
];

export const PRACTICE_EXAMPLE_THEME: PracticePairTheme = {
  row: "bg-fuchsia-100/80 border-fuchsia-400",
  badge: "bg-fuchsia-200 border-fuchsia-500 text-fuchsia-900",
  option: "bg-fuchsia-100/80 border-fuchsia-400",
  optionBadge: "bg-fuchsia-200 border-fuchsia-500 text-fuchsia-900",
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
  const lines: string[] = [];

  const trimmedPinyin = pinyin?.trim();
  if (showPinyin && trimmedPinyin) {
    lines.push(trimmedPinyin);
  }

  const trimmedEnglish = english?.trim();
  if (showEnglish && trimmedEnglish) {
    lines.push(trimmedEnglish);
  }

  return lines;
}
