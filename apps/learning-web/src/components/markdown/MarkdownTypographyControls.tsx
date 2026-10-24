import { useState } from "react";
import {
  Bold,
  Highlighter,
  Italic,
  Palette,
  Quote,
  Strikethrough,
  Underline,
} from "lucide-react";
import { ColorPalettePopover } from "./ColorPalettePopover";
import {
  ToolbarButton,
  ToolbarDivider,
  ToolbarSelect,
} from "./ToolbarPrimitives";
import {
  NOTE_CLASS_GROUPS,
  NOTE_FONT_FAMILIES,
  NOTE_FONT_SIZES,
  NOTE_HIGHLIGHT_COLORS,
  NOTE_TEXT_COLORS,
} from "./rich-text";
import type {
  MarkdownBlockStyle,
  MarkdownFormat,
} from "./markdown-format-types";

type MarkdownTypographyControlsProps = {
  onFormat: (format: MarkdownFormat) => void;
};

export function MarkdownTypographyControls({
  onFormat,
}: MarkdownTypographyControlsProps) {
  const [blockStyle, setBlockStyle] = useState<MarkdownBlockStyle>("paragraph");
  const [fontSizeId, setFontSizeId] = useState("base");
  const [fontFamilyId, setFontFamilyId] = useState("default");

  const handleBlockStyleChange = (value: string) => {
    const style = value as MarkdownBlockStyle;
    setBlockStyle(style);
    onFormat({ kind: "blockStyle", style });
  };

  const handleFontSizeChange = (value: string) => {
    const option = NOTE_FONT_SIZES.find((item) => item.id === value);
    if (!option) {
      return;
    }

    setFontSizeId(option.id);
    onFormat({
      kind: "spanClass",
      className: option.className,
      groupPrefix: NOTE_CLASS_GROUPS.size,
      placeholder: "sized text",
    });
  };

  const handleFontFamilyChange = (value: string) => {
    const option = NOTE_FONT_FAMILIES.find((item) => item.id === value);
    if (!option) {
      return;
    }

    setFontFamilyId(option.id);
    onFormat({
      kind: "spanClass",
      className: option.className,
      groupPrefix: NOTE_CLASS_GROUPS.family,
      placeholder: "styled text",
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-0.5">
        <ToolbarSelect
          label="Paragraph style"
          value={blockStyle}
          onChange={handleBlockStyleChange}
          className="w-[6.9rem]"
        >
          <option value="paragraph">Paragraph</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
          <option value="quote">Quote</option>
        </ToolbarSelect>

        <ToolbarSelect
          label="Font size"
          value={fontSizeId}
          onChange={handleFontSizeChange}
          className="w-[6.3rem]"
        >
          {NOTE_FONT_SIZES.map((size) => (
            <option key={size.id} value={size.id}>
              {size.label}
            </option>
          ))}
        </ToolbarSelect>

        <ToolbarSelect
          label="Font family"
          value={fontFamilyId}
          onChange={handleFontFamilyChange}
          className="w-[6.7rem]"
        >
          {NOTE_FONT_FAMILIES.map((font) => (
            <option key={font.id} value={font.id}>
              {font.label}
            </option>
          ))}
        </ToolbarSelect>

        <ToolbarButton
          label="Quote block"
          icon={Quote}
          onClick={() => {
            setBlockStyle("quote");
            onFormat({ kind: "blockStyle", style: "quote" });
          }}
        />
      </div>

      <ToolbarDivider />

      <div className="flex items-center gap-0.5">
        <ToolbarButton
          label="Bold"
          icon={Bold}
          onClick={() =>
            onFormat({
              kind: "wrap",
              before: "**",
              after: "**",
              placeholder: "bold text",
              toggle: true,
            })
          }
        />
        <ToolbarButton
          label="Italic"
          icon={Italic}
          onClick={() =>
            onFormat({
              kind: "wrap",
              before: "_",
              after: "_",
              placeholder: "italic text",
              toggle: true,
            })
          }
        />
        <ToolbarButton
          label="Underline"
          icon={Underline}
          onClick={() =>
            onFormat({
              kind: "tag",
              tag: "u",
              placeholder: "underlined text",
            })
          }
        />
        <ToolbarButton
          label="Strikethrough"
          icon={Strikethrough}
          onClick={() =>
            onFormat({
              kind: "tag",
              tag: "s",
              placeholder: "strikethrough text",
            })
          }
        />
      </div>

      <ToolbarDivider />

      <div className="flex items-center gap-0.5">
        <ColorPalettePopover
          label="Text color"
          icon={Palette}
          colors={NOTE_TEXT_COLORS}
          onSelect={(className) =>
            onFormat({
              kind: "spanClass",
              className,
              groupPrefix: NOTE_CLASS_GROUPS.color,
              placeholder: "colored text",
            })
          }
        />
        <ColorPalettePopover
          label="Highlight color"
          icon={Highlighter}
          colors={NOTE_HIGHLIGHT_COLORS}
          onSelect={(className) =>
            onFormat({
              kind: "spanClass",
              className,
              groupPrefix: NOTE_CLASS_GROUPS.highlight,
              placeholder: "highlighted text",
            })
          }
        />
      </div>
    </>
  );
}
