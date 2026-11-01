import {
  Children,
  createContext,
  isValidElement,
  useContext,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "@repo/utils";
import { toLowercasePinyin } from "@/lib/pinyin";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
import { SmartPinyinText } from "./SmartPinyinText";

type TextTag = "p" | "div" | "span";

type LocalizedTextStackComposeProps = {
  children: ReactNode;
  className?: string;
};

type LocalizedTextStackLegacyProps = {
  primary?: string;
  secondaryLines?: string[];
  primaryAs?: TextTag;
  primaryClassName?: string;
  secondaryClassName?: string;
  containerClassName?: string;
  beforeSecondary?: ReactNode;
};

export type LocalizedTextStackProps =
  | LocalizedTextStackComposeProps
  | LocalizedTextStackLegacyProps;

export type LocalizedTextLineProps = {
  children?: ReactNode;
  className?: string;
  as?: TextTag;
  visible?: boolean;
};

const DEFAULT_LOCALIZED_STACK_CLASS = "min-w-0 space-y-0";
const CHINESE_FONT_DOWNGRADE_MAP: Record<string, string> = {
  black: "extrabold",
  extrabold: "bold",
  bold: "semibold",
  semibold: "medium",
  medium: "medium",
};

const CHINESE_HEAVY_FONT_PATTERN =
  /\bfont-(black|extrabold|bold|semibold|medium)\b/g;
const ANY_FONT_PATTERN =
  /\bfont-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)\b/;
const ENGLISH_HEAVY_FONT_PATTERN =
  /\bfont-(black|extrabold|bold|semibold|medium)\b/g;

function downshiftChineseWeight(className?: string): string {
  const resolved = className?.trim() ?? "";
  const normalized = resolved.replace(
    CHINESE_HEAVY_FONT_PATTERN,
    (_, token: string) =>
      `font-${CHINESE_FONT_DOWNGRADE_MAP[token] ?? "normal"}`,
  );

  if (ANY_FONT_PATTERN.test(normalized)) {
    return normalized;
  }

  return cn(normalized, "font-medium");
}

function softenTranslationClassName(className?: string): string {
  const resolved = className?.trim() ?? "";
  const normalized = resolved
    .replace(ENGLISH_HEAVY_FONT_PATTERN, "font-normal")
    .replace(/\btext-stone-(900|800|700)\b/g, "text-stone-600")
    .replace(/\bdark:text-foreground\b/g, "dark:text-muted-foreground");

  const hasFontWeight = ANY_FONT_PATTERN.test(normalized);
  const hasColorToken =
    /\b(?:dark:)?text-(?:[a-z]+-[0-9]{2,3}|foreground|muted-foreground)\b/.test(
      normalized,
    );

  return cn(
    normalized,
    hasFontWeight ? undefined : "font-normal",
    hasColorToken ? undefined : "text-stone-600 dark:text-muted-foreground",
  );
}

function normalizeNode(node?: ReactNode): ReactNode | null {
  if (node === null || node === undefined || node === false) {
    return null;
  }

  if (typeof node === "string") {
    const trimmed = node.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  return node;
}

function normalizePinyinNode(node?: ReactNode): ReactNode | null {
  if (node === null || node === undefined || node === false) {
    return null;
  }

  if (typeof node === "string") {
    const normalized = toLowercasePinyin(node);
    return normalized.length > 0 ? normalized : null;
  }

  if (Array.isArray(node)) {
    const normalizedNodes = node
      .map((entry) => normalizePinyinNode(entry))
      .filter(
        (entry): entry is ReactNode =>
          entry !== null && entry !== undefined && entry !== false,
      );

    return normalizedNodes.length > 0 ? normalizedNodes : null;
  }

  return node;
}

type SmartPinyinContextValue = {
  hasPinyin: boolean;
  pinyinText: string;
  showPinyin: boolean;
};

const EMPTY_SMART_PINYIN_CONTEXT: SmartPinyinContextValue = {
  hasPinyin: false,
  pinyinText: "",
  showPinyin: false,
};

const LocalizedToneSource = createContext(EMPTY_SMART_PINYIN_CONTEXT);

function getPinyinText(node: ReactNode): string {
  return Children.toArray(node)
    .map((part) => {
      if (typeof part === "string" || typeof part === "number") {
        return String(part);
      }
      if (isValidElement(part)) {
        return getPinyinText(
          (part.props as { children?: ReactNode }).children,
        );
      }
      return "";
    })
    .join("");
}

function getSmartPinyinContext(children: ReactNode): SmartPinyinContextValue {
  const pinyinChild = Children.toArray(children).find(
    (child) => isValidElement(child) && child.type === LocalizedTextPinyin,
  );
  if (!pinyinChild || !isValidElement(pinyinChild)) {
    return EMPTY_SMART_PINYIN_CONTEXT;
  }

  const props = pinyinChild.props as {
    children?: ReactNode;
    visible?: boolean;
  };
  const pinyinText = getPinyinText(props.children);
  return {
    hasPinyin: true,
    pinyinText,
    showPinyin:
      props.visible !== false &&
      (Boolean(pinyinText.trim()) || props.visible === true),
  };
}

function normalizeLine(value?: string): string | null {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isComposeProps(
  props: LocalizedTextStackProps,
): props is LocalizedTextStackComposeProps {
  return "children" in props;
}

function LocalizedTextLine({
  children,
  className,
  as = "p",
  visible = true,
}: LocalizedTextLineProps) {
  if (!visible) {
    return null;
  }

  const content = normalizeNode(children);
  if (!content) {
    return null;
  }

  const Tag = as;
  return <Tag className={className}>{content}</Tag>;
}

function LocalizedTextChinese({ className, ...props }: LocalizedTextLineProps) {
  const pinyin = useContext(LocalizedToneSource);
  const toneColors = useLessonPreferencesStore((state) => state.toneColors);
  const content = normalizeNode(props.children);
  return (
    <LocalizedTextLine
      {...props}
      className={cn(
        "hanzi-text wrap-break-word",
        downshiftChineseWeight(className),
        pinyin.hasPinyin && "!leading-[1.7]",
      )}
    >
      {typeof content === "string" && pinyin.hasPinyin
        ? (
            <SmartPinyinText
              chinese={content}
              pinyinText={pinyin.pinyinText}
              showPinyin={pinyin.showPinyin}
              toneColors={toneColors}
            />
          )
        : content}
    </LocalizedTextLine>
  );
}

function LocalizedTextPinyin({ children, ...props }: LocalizedTextLineProps) {
  const smartPair = useContext(LocalizedToneSource);
  if (smartPair.hasPinyin) return null;
  const normalized = normalizeNode(children);
  return (
    <LocalizedTextLine {...props}>
      {normalizePinyinNode(normalized)}
    </LocalizedTextLine>
  );
}

function LocalizedTextEnglish({ className, ...props }: LocalizedTextLineProps) {
  return (
    <LocalizedTextLine
      {...props}
      className={softenTranslationClassName(className)}
    />
  );
}

function LocalizedTextStackBase(props: LocalizedTextStackProps) {
  if (isComposeProps(props)) {
    const { children, className } = props;
    return (
      <LocalizedToneSource.Provider value={getSmartPinyinContext(children)}>
        <div className={cn(DEFAULT_LOCALIZED_STACK_CLASS, className)}>
          {children}
        </div>
      </LocalizedToneSource.Provider>
    );
  }

  const {
    primary,
    secondaryLines,
    primaryAs = "p",
    primaryClassName,
    secondaryClassName,
    containerClassName,
    beforeSecondary,
  } = props;

  const PrimaryTag = primaryAs;
  const primaryLine = normalizeLine(primary);
  const lines = (secondaryLines ?? [])
    .map((line) => normalizeLine(line))
    .filter((line): line is string => Boolean(line));

  return (
    <div className={cn(DEFAULT_LOCALIZED_STACK_CLASS, containerClassName)}>
      {primaryLine ? (
        <PrimaryTag className={primaryClassName}>{primaryLine}</PrimaryTag>
      ) : null}
      {beforeSecondary}
      {lines.map((line, index) => (
        <p key={`${index}:${line}`} className={secondaryClassName}>
          {line}
        </p>
      ))}
    </div>
  );
}

type LocalizedTextStackCompound = {
  (props: LocalizedTextStackProps): ReactElement;
  Chinese: (props: LocalizedTextLineProps) => ReactElement | null;
  Pinyin: (props: LocalizedTextLineProps) => ReactElement | null;
  English: (props: LocalizedTextLineProps) => ReactElement | null;
};

export const LocalizedTextStack = Object.assign(LocalizedTextStackBase, {
  Chinese: LocalizedTextChinese,
  Pinyin: LocalizedTextPinyin,
  English: LocalizedTextEnglish,
}) as LocalizedTextStackCompound;
