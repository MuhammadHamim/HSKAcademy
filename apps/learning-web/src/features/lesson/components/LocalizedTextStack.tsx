import type { ReactElement, ReactNode } from "react";
import { cn } from "@repo/utils";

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

const DEFAULT_LOCALIZED_STACK_CLASS = "space-y-0.5";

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

function LocalizedTextChinese(props: LocalizedTextLineProps) {
  return <LocalizedTextLine {...props} />;
}

function LocalizedTextPinyin(props: LocalizedTextLineProps) {
  return <LocalizedTextLine {...props} />;
}

function LocalizedTextEnglish(props: LocalizedTextLineProps) {
  return <LocalizedTextLine {...props} />;
}

function LocalizedTextStackBase(props: LocalizedTextStackProps) {
  if (isComposeProps(props)) {
    const { children, className } = props;
    return (
      <div className={cn(DEFAULT_LOCALIZED_STACK_CLASS, className)}>
        {children}
      </div>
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