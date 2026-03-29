import { create } from "zustand";

// ── Types ──────────────────────────────────────────────────────────────────

type QuestionEntry = { id: string; order: number };

type MatchSentencesState = {
  exerciseId: string;
  activeQuestionId: string;
  answersByQuestion: Record<string, string>;
  submitted: boolean;
};

type MatchSentencesActions = {
  /** Call once per exercise mount. Resets state if exerciseId changes. */
  initExercise: (exerciseId: string, firstQuestionId: string) => void;
  activateQuestion: (questionId: string) => void;
  /**
   * Assigns optionId to the activeQuestionId.
   * Enforces uniqueness: removes the option from any other question first.
   * If the same option is already on this question, it deselects (toggle).
   * Automatically advances activeQuestionId to the next unanswered question.
   */
  assignOption: (
    activeQuestionId: string,
    optionId: string,
    allQuestions: QuestionEntry[],
  ) => void;
  reset: (firstQuestionId: string) => void;
  submit: () => void;
};

// ── Helpers ────────────────────────────────────────────────────────────────

function getNextUnansweredId(
  allQuestions: QuestionEntry[],
  currentId: string,
  answers: Record<string, string>,
): string {
  const ids = allQuestions.map((q) => q.id);
  const currentIndex = ids.indexOf(currentId);

  // Search after the current question first
  for (let i = currentIndex + 1; i < ids.length; i++) {
    const id = ids[i];
    if (id && !answers[id]) return id;
  }

  // Wrap around from the beginning
  for (const id of ids) {
    if (!answers[id]) return id;
  }

  // All answered – stay on current
  return currentId;
}

// ── Store ──────────────────────────────────────────────────────────────────

export const useMatchSentencesStore = create<
  MatchSentencesState & MatchSentencesActions
>((set, get) => ({
  exerciseId: "",
  activeQuestionId: "",
  answersByQuestion: {},
  submitted: false,

  initExercise(exerciseId, firstQuestionId) {
    // Guard: don't reset if the same exercise is already loaded
    if (get().exerciseId === exerciseId) return;
    set({
      exerciseId,
      activeQuestionId: firstQuestionId,
      answersByQuestion: {},
      submitted: false,
    });
  },

  activateQuestion(questionId) {
    set({ activeQuestionId: questionId });
  },

  assignOption(activeQuestionId, optionId, allQuestions) {
    const current = get().answersByQuestion;
    const next: Record<string, string> = { ...current };

    // Remove this option from any other question (unique constraint)
    for (const qId of Object.keys(next)) {
      if (qId !== activeQuestionId && next[qId] === optionId) {
        delete next[qId];
      }
    }

    // Toggle: clicking the already-assigned option deselects it
    if (next[activeQuestionId] === optionId) {
      delete next[activeQuestionId];
    } else {
      next[activeQuestionId] = optionId;
    }

    const nextActiveId = getNextUnansweredId(
      allQuestions,
      activeQuestionId,
      next,
    );

    set({
      answersByQuestion: next,
      submitted: false,
      activeQuestionId: nextActiveId,
    });
  },

  reset(firstQuestionId) {
    set({
      answersByQuestion: {},
      submitted: false,
      activeQuestionId: firstQuestionId,
    });
  },

  submit() {
    set({ submitted: true });
  },
}));
