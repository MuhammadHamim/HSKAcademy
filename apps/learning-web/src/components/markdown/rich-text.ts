export type NoteColorOption = {
  id: string;
  label: string;
  className: string | null;
  swatch: string | null;
};

export type NoteFontSizeOption = {
  id: string;
  label: string;
  className: string | null;
};

export type NoteFontFamilyOption = {
  id: string;
  label: string;
  className: string | null;
};

export type NoteAlignmentOption = {
  id: string;
  label: string;
  className: string | null;
};

export const NOTE_CLASS_GROUPS = {
  color: "hsk-note-color-",
  size: "hsk-note-size-",
  family: "hsk-note-font-",
  highlight: "hsk-note-bg-",
  align: "hsk-note-align-",
} as const;

export const NOTE_FONT_SIZES: readonly NoteFontSizeOption[] = [
  { id: "12px", label: "12px", className: "hsk-note-size-12px" },
  { id: "14px", label: "14px", className: "hsk-note-size-14px" },
  { id: "18px", label: "18px", className: "hsk-note-size-18px" },
  { id: "24px", label: "24px", className: "hsk-note-size-24px" },
  { id: "30px", label: "30px", className: "hsk-note-size-30px" },
  { id: "36px", label: "36px", className: "hsk-note-size-36px" },
  { id: "48px", label: "48px", className: "hsk-note-size-48px" },
  { id: "60px", label: "60px", className: "hsk-note-size-60px" },
];

export const NOTE_FONT_FAMILIES: readonly NoteFontFamilyOption[] = [
  { id: "default", label: "Default font", className: null },
  { id: "sans", label: "Sans serif", className: "hsk-note-font-sans" },
  { id: "serif", label: "Serif", className: "hsk-note-font-serif" },
  { id: "kai", label: "Kai (楷体)", className: "hsk-note-font-kai" },
  { id: "mono", label: "Monospace", className: "hsk-note-font-mono" },
];

export const NOTE_TEXT_COLORS: readonly NoteColorOption[] = [
  { id: "default", label: "Default color", className: null, swatch: null },
  { id: "slate", label: "Slate", className: "hsk-note-color-slate", swatch: "#475569" },
  { id: "red", label: "Red", className: "hsk-note-color-red", swatch: "#dc2626" },
  { id: "orange", label: "Orange", className: "hsk-note-color-orange", swatch: "#ea580c" },
  { id: "amber", label: "Amber", className: "hsk-note-color-amber", swatch: "#d97706" },
  { id: "green", label: "Green", className: "hsk-note-color-green", swatch: "#16a34a" },
  { id: "emerald", label: "Emerald", className: "hsk-note-color-emerald", swatch: "#059669" },
  { id: "teal", label: "Teal", className: "hsk-note-color-teal", swatch: "#0d9488" },
  { id: "sky", label: "Sky", className: "hsk-note-color-sky", swatch: "#0284c7" },
  { id: "blue", label: "Blue", className: "hsk-note-color-blue", swatch: "#2563eb" },
  { id: "indigo", label: "Indigo", className: "hsk-note-color-indigo", swatch: "#4f46e5" },
  { id: "violet", label: "Violet", className: "hsk-note-color-violet", swatch: "#7c3aed" },
  { id: "pink", label: "Pink", className: "hsk-note-color-pink", swatch: "#db2777" },
  { id: "rose", label: "Rose", className: "hsk-note-color-rose", swatch: "#e11d48" },
];

export const NOTE_HIGHLIGHT_COLORS: readonly NoteColorOption[] = [
  { id: "none", label: "No highlight", className: null, swatch: null },
  {
    id: "yellow",
    label: "Yellow highlight",
    className: "hsk-note-bg-yellow",
    swatch: "#fef08a",
  },
  {
    id: "green",
    label: "Green highlight",
    className: "hsk-note-bg-green",
    swatch: "#bbf7d0",
  },
  {
    id: "blue",
    label: "Blue highlight",
    className: "hsk-note-bg-blue",
    swatch: "#bfdbfe",
  },
  {
    id: "pink",
    label: "Pink highlight",
    className: "hsk-note-bg-pink",
    swatch: "#fbcfe8",
  },
  {
    id: "purple",
    label: "Purple highlight",
    className: "hsk-note-bg-purple",
    swatch: "#e9d5ff",
  },
  {
    id: "orange",
    label: "Orange highlight",
    className: "hsk-note-bg-orange",
    swatch: "#fed7aa",
  },
];

export const NOTE_ALIGNMENTS: readonly NoteAlignmentOption[] = [
  { id: "left", label: "Align left", className: null },
  { id: "center", label: "Align center", className: "hsk-note-align-center" },
  { id: "right", label: "Align right", className: "hsk-note-align-right" },
  { id: "justify", label: "Justify", className: "hsk-note-align-justify" },
];
