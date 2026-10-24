import { useCallback, useEffect, useState } from "react";
import {
  deleteGrammarNote,
  readGrammarNote,
  saveGrammarNote,
  type GrammarNote,
} from "../services/grammar-notes.service";

type UseGrammarNoteArgs = {
  courseId: string;
  lessonId: string;
  grammarPointId: string;
};

export function useGrammarNote({
  courseId,
  lessonId,
  grammarPointId,
}: UseGrammarNoteArgs) {
  const [note, setNote] = useState<GrammarNote | null>(() =>
    readGrammarNote({ courseId, lessonId }, grammarPointId),
  );

  useEffect(() => {
    setNote(readGrammarNote({ courseId, lessonId }, grammarPointId));
  }, [courseId, lessonId, grammarPointId]);

  const saveNote = useCallback(
    (markdown: string) => {
      const savedNote = saveGrammarNote(
        { courseId, lessonId },
        grammarPointId,
        markdown,
      );
      setNote(savedNote);
      return savedNote;
    },
    [courseId, grammarPointId, lessonId],
  );

  const removeNote = useCallback(() => {
    deleteGrammarNote({ courseId, lessonId }, grammarPointId);
    setNote(null);
  }, [courseId, grammarPointId, lessonId]);

  return { note, saveNote, removeNote };
}
