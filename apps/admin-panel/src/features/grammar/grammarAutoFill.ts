import { toPinyin } from "@/features/content/shared/helpers";
import type { CreateGrammarValues } from "./schemas";

type GrammarDraft = {
  title: string;
  explanation: string;
  structure: string;
  examples: Array<{
    textZh: string;
    textEn: string;
  }>;
};

const grammarHeadingRegex = /^\s*(\d+)\s*[.)]\s*(.+?)\s*$/;
const explanationLabelRegex = /^explanation\s*:/i;
const structureLabelRegex = /^structure\s*:/i;
const examplesLabelRegex = /^examples\s*:?\s*$/i;
const explanationLineRegex = /^explanation\s*:\s*(.*)$/i;
const structureLineRegex = /^structure\s*:\s*(.*)$/i;

function normalizeLineBreaks(input: string) {
  return input.replace(/\r\n?/g, "\n");
}

function parseHeading(line: string) {
  const match = line.match(grammarHeadingRegex);
  if (!match) return null;

  const title = match[2]?.trim();
  if (!title) return null;

  return title;
}

function isSectionLabel(line: string) {
  return (
    explanationLabelRegex.test(line) ||
    structureLabelRegex.test(line) ||
    examplesLabelRegex.test(line)
  );
}

function containsChinese(text: string) {
  return /[\u3400-\u9fff]/.test(text);
}

function parseUnnumberedHeading(
  line: string,
  nextNonEmptyLine: string | undefined,
) {
  if (!line.trim() || isSectionLabel(line)) return null;
  if (!nextNonEmptyLine) return null;

  if (explanationLabelRegex.test(nextNonEmptyLine.trim())) {
    return line.trim();
  }

  return null;
}

function parseSections(input: string) {
  const lines = normalizeLineBreaks(input).split("\n");
  const sections: Array<{ title: string; lines: string[] }> = [];
  let current: { title: string; lines: string[] } | null = null;

  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index] ?? "";
    const line = rawLine.trim();
    if (!line) continue;

    const nextNonEmptyLine = lines
      .slice(index + 1)
      .map((item) => item.trim())
      .find(Boolean);

    const heading = parseHeading(line);
    if (heading) {
      current = { title: heading, lines: [] };
      sections.push(current);
      continue;
    }

    const unnumberedHeading = parseUnnumberedHeading(line, nextNonEmptyLine);
    if (unnumberedHeading) {
      current = { title: unnumberedHeading, lines: [] };
      sections.push(current);
      continue;
    }

    if (!current) {
      current = { title: `Grammar ${sections.length + 1}`, lines: [] };
      sections.push(current);
    }

    current.lines.push(line);
  }

  return sections;
}

function toHtmlParagraphs(text: string) {
  const normalized = text.trim();
  if (!normalized) return "";

  return normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${line}</p>`)
    .join("");
}

function sanitizeExampleLine(line: string) {
  return line.replace(/^[-*•]\s*/, "").trim();
}

function parseGrammarSection(lines: string[]) {
  const explanationParts: string[] = [];
  const structureParts: string[] = [];
  const examples: Array<{ textZh: string; textEn: string }> = [];
  let mode: "none" | "explanation" | "structure" | "examples" = "none";
  let pendingExample: { textZh: string; textEn: string } | null = null;

  for (const line of lines) {
    const explanationMatch = line.match(explanationLineRegex);
    if (explanationMatch) {
      mode = "explanation";
      const rest = explanationMatch[1]?.trim();
      if (rest) explanationParts.push(rest);
      continue;
    }

    const structureMatch = line.match(structureLineRegex);
    if (structureMatch) {
      mode = "structure";
      const rest = structureMatch[1]?.trim();
      if (rest) structureParts.push(rest);
      continue;
    }

    if (examplesLabelRegex.test(line)) {
      mode = "examples";
      continue;
    }

    if (mode === "examples") {
      const text = sanitizeExampleLine(line);
      if (!text) continue;

      if (containsChinese(text)) {
        const next = { textZh: text, textEn: "" };
        examples.push(next);
        pendingExample = next;
      } else if (pendingExample && !pendingExample.textEn.trim()) {
        pendingExample.textEn = text;
      }

      continue;
    }

    if (mode === "structure") {
      structureParts.push(line.trim());
      continue;
    }

    if (mode === "explanation") {
      explanationParts.push(line.trim());
      continue;
    }

    explanationParts.push(line.trim());
  }

  return {
    explanation: explanationParts.join("\n").trim(),
    structure: structureParts.join(" ").trim(),
    examples,
  };
}

export function parseGrammarPasteText(input: string): GrammarDraft[] {
  const sections = parseSections(input);

  return sections
    .map((section) => {
      const parsed = parseGrammarSection(section.lines);
      return {
        title: section.title,
        explanation: parsed.explanation,
        structure: parsed.structure,
        examples: parsed.examples,
      };
    })
    .filter(
      (item) =>
        item.title.trim().length > 0 ||
        item.explanation.trim().length > 0 ||
        item.examples.length > 0,
    );
}

export function buildGrammarItemsFromPaste(
  input: string,
): CreateGrammarValues["items"] {
  const drafts = parseGrammarPasteText(input);

  return drafts.map((draft, draftIndex) => ({
    reading: "",
    title: draft.title,
    order: draftIndex + 1,
    explanation: toHtmlParagraphs(draft.explanation),
    structure: draft.structure,
    examples:
      draft.examples.length > 0
        ? draft.examples.map((example, lineIndex) => ({
            textZh: example.textZh,
            textEn: example.textEn,
            textPinyin: toPinyin(example.textZh),
            textAudio: "",
            order: lineIndex + 1,
          }))
        : [
            {
              textZh: "",
              textEn: "",
              textPinyin: "",
              textAudio: "",
              order: 1,
            },
          ],
  }));
}
