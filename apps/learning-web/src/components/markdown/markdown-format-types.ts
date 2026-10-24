export type MarkdownBlockStyle = "paragraph" | "h1" | "h2" | "h3" | "quote";

export type MarkdownFormat =
  | {
      kind: "wrap";
      before: string;
      after: string;
      placeholder: string;
      toggle?: boolean;
    }
  | {
      kind: "spanClass";
      className: string | null;
      groupPrefix: string;
      placeholder: string;
    }
  | { kind: "tag"; tag: "u" | "s"; placeholder: string }
  | {
      kind: "linePrefix";
      prefix: string;
      placeholder: string;
      numbered?: boolean;
    }
  | { kind: "blockStyle"; style: MarkdownBlockStyle }
  | { kind: "align"; className: string | null; placeholder: string }
  | { kind: "clearFormatting" }
  | { kind: "insert"; text: string };

export type MarkdownEditResult = {
  value: string;
  selectionStart: number;
  selectionEnd: number;
};
