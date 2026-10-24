export type GrammarNote = {
  markdown: string;
  updatedAt: string;
};

type GrammarNoteMap = Record<string, GrammarNote>;

type GrammarNoteScope = {
  courseId: string;
  lessonId: string;
};

const GRAMMAR_NOTES_STORAGE_PREFIX = "hsk.lesson.grammar-notes.v1";

function getStorageKey({ courseId, lessonId }: GrammarNoteScope): string {
  return `${GRAMMAR_NOTES_STORAGE_PREFIX}.${courseId}.${lessonId}`;
}

function isValidGrammarNote(value: unknown): value is GrammarNote {
  if (!value || typeof value !== "object") {
    return false;
  }

  const note = value as Partial<GrammarNote>;
  return (
    typeof note.markdown === "string" &&
    note.markdown.trim().length > 0 &&
    typeof note.updatedAt === "string" &&
    Number.isFinite(Date.parse(note.updatedAt))
  );
}

function readNoteMap(scope: GrammarNoteScope): GrammarNoteMap {
  if (typeof window === "undefined") {
    return {};
  }

  try {
    const raw = window.localStorage.getItem(getStorageKey(scope));
    if (!raw) {
      return {};
    }

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return {};
    }

    const notes: GrammarNoteMap = {};
    for (const [grammarPointId, value] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (isValidGrammarNote(value)) {
        notes[grammarPointId] = value;
      }
    }

    return notes;
  } catch {
    return {};
  }
}

function writeNoteMap(scope: GrammarNoteScope, notes: GrammarNoteMap): void {
  if (typeof window === "undefined") {
    return;
  }

  const storageKey = getStorageKey(scope);

  try {
    if (Object.keys(notes).length === 0) {
      window.localStorage.removeItem(storageKey);
      return;
    }

    window.localStorage.setItem(storageKey, JSON.stringify(notes));
  } catch {
    throw new Error(
      "Could not save the note in this browser. Check that local storage is enabled.",
    );
  }
}

export function readGrammarNote(
  scope: GrammarNoteScope,
  grammarPointId: string,
): GrammarNote | null {
  return readNoteMap(scope)[grammarPointId] ?? null;
}

export function saveGrammarNote(
  scope: GrammarNoteScope,
  grammarPointId: string,
  markdown: string,
): GrammarNote {
  const trimmedMarkdown = markdown.trim();
  if (!trimmedMarkdown) {
    throw new Error("Grammar note cannot be empty.");
  }

  const note: GrammarNote = {
    markdown: trimmedMarkdown,
    updatedAt: new Date().toISOString(),
  };

  writeNoteMap(scope, {
    ...readNoteMap(scope),
    [grammarPointId]: note,
  });

  return note;
}

export function deleteGrammarNote(
  scope: GrammarNoteScope,
  grammarPointId: string,
): void {
  const notes = readNoteMap(scope);
  if (!(grammarPointId in notes)) {
    return;
  }

  delete notes[grammarPointId];
  writeNoteMap(scope, notes);
}
