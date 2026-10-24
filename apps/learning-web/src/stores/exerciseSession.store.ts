import { create } from "zustand";

type SelectionByQuestion = Record<string, string>;

type FillTheBlanksSession = {
  selectionsByQuestion: SelectionByQuestion;
  submitted: boolean;
};

type ListenChoosePictureSession = {
  selectionsByQuestion: SelectionByQuestion;
  submitted: boolean;
};

type ListenChooseOptionsSession = {
  selectionsByQuestion: SelectionByQuestion;
  submitted: boolean;
};

type ListenDecideTrueFalseSentenceSession = {
  selectionsByQuestion: SelectionByQuestion;
  submitted: boolean;
};

type ListenDecideTrueFalsePictureSession = {
  selectionsByQuestion: SelectionByQuestion;
  submitted: boolean;
};

type MatchSentencesSession = {
  assignmentsByQuestion: SelectionByQuestion;
  submitted: boolean;
};

type ChooseRightAnswersSession = {
  selectionsByQuestion: SelectionByQuestion;
  submitted: boolean;
};

type ExerciseSessionStore = {
  fillTheBlanksByExercise: Record<string, FillTheBlanksSession>;
  listenChoosePictureByExercise: Record<string, ListenChoosePictureSession>;
  listenChooseOptionsByExercise: Record<string, ListenChooseOptionsSession>;
  listenDecideTrueFalsePictureByExercise: Record<
    string,
    ListenDecideTrueFalsePictureSession
  >;
  listenDecideTrueFalseSentenceByExercise: Record<
    string,
    ListenDecideTrueFalseSentenceSession
  >;
  matchSentencesByExercise: Record<string, MatchSentencesSession>;
  chooseRightAnswersByExercise: Record<string, ChooseRightAnswersSession>;
  resetAllSessions: () => void;

  initFillTheBlanksSession: (exerciseId: string) => void;
  selectFillTheBlanksOption: (
    exerciseId: string,
    questionId: string,
    optionId: string,
  ) => void;
  setFillTheBlanksSubmitted: (exerciseId: string, submitted: boolean) => void;
  resetFillTheBlanksSession: (exerciseId: string) => void;

  initListenChoosePictureSession: (exerciseId: string) => void;
  selectListenChoosePictureOption: (
    exerciseId: string,
    questionId: string,
    optionId: string,
  ) => void;
  setListenChoosePictureSubmitted: (
    exerciseId: string,
    submitted: boolean,
  ) => void;
  resetListenChoosePictureSession: (exerciseId: string) => void;

  initListenChooseOptionsSession: (exerciseId: string) => void;
  selectListenChooseOptionsOption: (
    exerciseId: string,
    questionId: string,
    optionId: string,
  ) => void;
  setListenChooseOptionsSubmitted: (
    exerciseId: string,
    submitted: boolean,
  ) => void;
  resetListenChooseOptionsSession: (exerciseId: string) => void;

  initListenDecideTrueFalsePictureSession: (exerciseId: string) => void;
  selectListenDecideTrueFalsePictureChoice: (
    exerciseId: string,
    questionId: string,
    choiceId: string,
  ) => void;
  setListenDecideTrueFalsePictureSubmitted: (
    exerciseId: string,
    submitted: boolean,
  ) => void;
  resetListenDecideTrueFalsePictureSession: (exerciseId: string) => void;

  initListenDecideTrueFalseSentenceSession: (exerciseId: string) => void;
  selectListenDecideTrueFalseSentenceChoice: (
    exerciseId: string,
    questionId: string,
    choiceId: string,
  ) => void;
  setListenDecideTrueFalseSentenceSubmitted: (
    exerciseId: string,
    submitted: boolean,
  ) => void;
  resetListenDecideTrueFalseSentenceSession: (exerciseId: string) => void;

  initMatchSentencesSession: (exerciseId: string) => void;
  assignMatchSentencesOption: (
    exerciseId: string,
    questionId: string,
    optionId: string,
  ) => void;
  setMatchSentencesSubmitted: (exerciseId: string, submitted: boolean) => void;
  resetMatchSentencesSession: (exerciseId: string) => void;

  initChooseRightAnswersSession: (exerciseId: string) => void;
  selectChooseRightAnswersOption: (
    exerciseId: string,
    questionId: string,
    optionId: string,
  ) => void;
  setChooseRightAnswersSubmitted: (
    exerciseId: string,
    submitted: boolean,
  ) => void;
  resetChooseRightAnswersSession: (exerciseId: string) => void;
};

const EMPTY_FILL_SESSION: FillTheBlanksSession = {
  selectionsByQuestion: {},
  submitted: false,
};

const EMPTY_LISTEN_SESSION: ListenChoosePictureSession = {
  selectionsByQuestion: {},
  submitted: false,
};

const EMPTY_LISTEN_OPTIONS_SESSION: ListenChooseOptionsSession = {
  selectionsByQuestion: {},
  submitted: false,
};

const EMPTY_LISTEN_TRUE_FALSE_SENTENCE_SESSION: ListenDecideTrueFalseSentenceSession =
  {
    selectionsByQuestion: {},
    submitted: false,
  };

const EMPTY_LISTEN_TRUE_FALSE_PICTURE_SESSION: ListenDecideTrueFalsePictureSession =
  {
    selectionsByQuestion: {},
    submitted: false,
  };

const EMPTY_MATCH_SESSION: MatchSentencesSession = {
  assignmentsByQuestion: {},
  submitted: false,
};

const EMPTY_CHOOSE_RIGHT_ANSWERS_SESSION: ChooseRightAnswersSession = {
  selectionsByQuestion: {},
  submitted: false,
};

export const useExerciseSessionStore = create<ExerciseSessionStore>(
  (set, get) => ({
    fillTheBlanksByExercise: {},
    listenChoosePictureByExercise: {},
    listenChooseOptionsByExercise: {},
    listenDecideTrueFalsePictureByExercise: {},
    listenDecideTrueFalseSentenceByExercise: {},
    matchSentencesByExercise: {},
    chooseRightAnswersByExercise: {},
    resetAllSessions: () =>
      set({
        fillTheBlanksByExercise: {},
        listenChoosePictureByExercise: {},
        listenChooseOptionsByExercise: {},
        listenDecideTrueFalsePictureByExercise: {},
        listenDecideTrueFalseSentenceByExercise: {},
        matchSentencesByExercise: {},
        chooseRightAnswersByExercise: {},
      }),

    initFillTheBlanksSession: (exerciseId) => {
      if (get().fillTheBlanksByExercise[exerciseId]) {
        return;
      }

      set((state) => ({
        fillTheBlanksByExercise: {
          ...state.fillTheBlanksByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },
    selectFillTheBlanksOption: (exerciseId, questionId, optionId) => {
      set((state) => {
        const current =
          state.fillTheBlanksByExercise[exerciseId] ?? EMPTY_FILL_SESSION;
        return {
          fillTheBlanksByExercise: {
            ...state.fillTheBlanksByExercise,
            [exerciseId]: {
              ...current,
              selectionsByQuestion: {
                ...current.selectionsByQuestion,
                [questionId]: optionId,
              },
            },
          },
        };
      });
    },
    setFillTheBlanksSubmitted: (exerciseId, submitted) => {
      set((state) => {
        const current =
          state.fillTheBlanksByExercise[exerciseId] ?? EMPTY_FILL_SESSION;
        return {
          fillTheBlanksByExercise: {
            ...state.fillTheBlanksByExercise,
            [exerciseId]: {
              ...current,
              submitted,
            },
          },
        };
      });
    },
    resetFillTheBlanksSession: (exerciseId) => {
      set((state) => ({
        fillTheBlanksByExercise: {
          ...state.fillTheBlanksByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },

    initListenChoosePictureSession: (exerciseId) => {
      if (get().listenChoosePictureByExercise[exerciseId]) {
        return;
      }

      set((state) => ({
        listenChoosePictureByExercise: {
          ...state.listenChoosePictureByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },
    selectListenChoosePictureOption: (exerciseId, questionId, optionId) => {
      set((state) => {
        const current =
          state.listenChoosePictureByExercise[exerciseId] ??
          EMPTY_LISTEN_SESSION;
        return {
          listenChoosePictureByExercise: {
            ...state.listenChoosePictureByExercise,
            [exerciseId]: {
              ...current,
              selectionsByQuestion: {
                ...current.selectionsByQuestion,
                [questionId]: optionId,
              },
            },
          },
        };
      });
    },
    setListenChoosePictureSubmitted: (exerciseId, submitted) => {
      set((state) => {
        const current =
          state.listenChoosePictureByExercise[exerciseId] ??
          EMPTY_LISTEN_SESSION;
        return {
          listenChoosePictureByExercise: {
            ...state.listenChoosePictureByExercise,
            [exerciseId]: {
              ...current,
              submitted,
            },
          },
        };
      });
    },
    resetListenChoosePictureSession: (exerciseId) => {
      set((state) => ({
        listenChoosePictureByExercise: {
          ...state.listenChoosePictureByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },

    initListenChooseOptionsSession: (exerciseId) => {
      if (get().listenChooseOptionsByExercise[exerciseId]) {
        return;
      }

      set((state) => ({
        listenChooseOptionsByExercise: {
          ...state.listenChooseOptionsByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },
    selectListenChooseOptionsOption: (exerciseId, questionId, optionId) => {
      set((state) => {
        const current =
          state.listenChooseOptionsByExercise[exerciseId] ??
          EMPTY_LISTEN_OPTIONS_SESSION;
        return {
          listenChooseOptionsByExercise: {
            ...state.listenChooseOptionsByExercise,
            [exerciseId]: {
              ...current,
              selectionsByQuestion: {
                ...current.selectionsByQuestion,
                [questionId]: optionId,
              },
            },
          },
        };
      });
    },
    setListenChooseOptionsSubmitted: (exerciseId, submitted) => {
      set((state) => {
        const current =
          state.listenChooseOptionsByExercise[exerciseId] ??
          EMPTY_LISTEN_OPTIONS_SESSION;
        return {
          listenChooseOptionsByExercise: {
            ...state.listenChooseOptionsByExercise,
            [exerciseId]: {
              ...current,
              submitted,
            },
          },
        };
      });
    },
    resetListenChooseOptionsSession: (exerciseId) => {
      set((state) => ({
        listenChooseOptionsByExercise: {
          ...state.listenChooseOptionsByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },

    initListenDecideTrueFalsePictureSession: (exerciseId) => {
      if (get().listenDecideTrueFalsePictureByExercise[exerciseId]) {
        return;
      }

      set((state) => ({
        listenDecideTrueFalsePictureByExercise: {
          ...state.listenDecideTrueFalsePictureByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },
    selectListenDecideTrueFalsePictureChoice: (
      exerciseId,
      questionId,
      choiceId,
    ) => {
      set((state) => {
        const current =
          state.listenDecideTrueFalsePictureByExercise[exerciseId] ??
          EMPTY_LISTEN_TRUE_FALSE_PICTURE_SESSION;

        return {
          listenDecideTrueFalsePictureByExercise: {
            ...state.listenDecideTrueFalsePictureByExercise,
            [exerciseId]: {
              ...current,
              selectionsByQuestion: {
                ...current.selectionsByQuestion,
                [questionId]: choiceId,
              },
            },
          },
        };
      });
    },
    setListenDecideTrueFalsePictureSubmitted: (exerciseId, submitted) => {
      set((state) => {
        const current =
          state.listenDecideTrueFalsePictureByExercise[exerciseId] ??
          EMPTY_LISTEN_TRUE_FALSE_PICTURE_SESSION;

        return {
          listenDecideTrueFalsePictureByExercise: {
            ...state.listenDecideTrueFalsePictureByExercise,
            [exerciseId]: {
              ...current,
              submitted,
            },
          },
        };
      });
    },
    resetListenDecideTrueFalsePictureSession: (exerciseId) => {
      set((state) => ({
        listenDecideTrueFalsePictureByExercise: {
          ...state.listenDecideTrueFalsePictureByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },

    initListenDecideTrueFalseSentenceSession: (exerciseId) => {
      if (get().listenDecideTrueFalseSentenceByExercise[exerciseId]) {
        return;
      }

      set((state) => ({
        listenDecideTrueFalseSentenceByExercise: {
          ...state.listenDecideTrueFalseSentenceByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },
    selectListenDecideTrueFalseSentenceChoice: (
      exerciseId,
      questionId,
      choiceId,
    ) => {
      set((state) => {
        const current =
          state.listenDecideTrueFalseSentenceByExercise[exerciseId] ??
          EMPTY_LISTEN_TRUE_FALSE_SENTENCE_SESSION;

        return {
          listenDecideTrueFalseSentenceByExercise: {
            ...state.listenDecideTrueFalseSentenceByExercise,
            [exerciseId]: {
              ...current,
              selectionsByQuestion: {
                ...current.selectionsByQuestion,
                [questionId]: choiceId,
              },
            },
          },
        };
      });
    },
    setListenDecideTrueFalseSentenceSubmitted: (exerciseId, submitted) => {
      set((state) => {
        const current =
          state.listenDecideTrueFalseSentenceByExercise[exerciseId] ??
          EMPTY_LISTEN_TRUE_FALSE_SENTENCE_SESSION;

        return {
          listenDecideTrueFalseSentenceByExercise: {
            ...state.listenDecideTrueFalseSentenceByExercise,
            [exerciseId]: {
              ...current,
              submitted,
            },
          },
        };
      });
    },
    resetListenDecideTrueFalseSentenceSession: (exerciseId) => {
      set((state) => ({
        listenDecideTrueFalseSentenceByExercise: {
          ...state.listenDecideTrueFalseSentenceByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },

    initMatchSentencesSession: (exerciseId) => {
      if (get().matchSentencesByExercise[exerciseId]) {
        return;
      }

      set((state) => ({
        matchSentencesByExercise: {
          ...state.matchSentencesByExercise,
          [exerciseId]: {
            assignmentsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },
    assignMatchSentencesOption: (exerciseId, questionId, optionId) => {
      set((state) => {
        const current =
          state.matchSentencesByExercise[exerciseId] ?? EMPTY_MATCH_SESSION;
        const nextAssignments: SelectionByQuestion = {
          ...current.assignmentsByQuestion,
        };

        for (const key of Object.keys(nextAssignments)) {
          if (key !== questionId && nextAssignments[key] === optionId) {
            delete nextAssignments[key];
          }
        }

        if (!optionId) {
          delete nextAssignments[questionId];
        } else {
          nextAssignments[questionId] = optionId;
        }

        return {
          matchSentencesByExercise: {
            ...state.matchSentencesByExercise,
            [exerciseId]: {
              ...current,
              assignmentsByQuestion: nextAssignments,
            },
          },
        };
      });
    },
    setMatchSentencesSubmitted: (exerciseId, submitted) => {
      set((state) => {
        const current =
          state.matchSentencesByExercise[exerciseId] ?? EMPTY_MATCH_SESSION;
        return {
          matchSentencesByExercise: {
            ...state.matchSentencesByExercise,
            [exerciseId]: {
              ...current,
              submitted,
            },
          },
        };
      });
    },
    resetMatchSentencesSession: (exerciseId) => {
      set((state) => ({
        matchSentencesByExercise: {
          ...state.matchSentencesByExercise,
          [exerciseId]: {
            assignmentsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },

    initChooseRightAnswersSession: (exerciseId) => {
      if (get().chooseRightAnswersByExercise[exerciseId]) {
        return;
      }

      set((state) => ({
        chooseRightAnswersByExercise: {
          ...state.chooseRightAnswersByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },
    selectChooseRightAnswersOption: (exerciseId, questionId, optionId) => {
      set((state) => {
        const current =
          state.chooseRightAnswersByExercise[exerciseId] ??
          EMPTY_CHOOSE_RIGHT_ANSWERS_SESSION;

        return {
          chooseRightAnswersByExercise: {
            ...state.chooseRightAnswersByExercise,
            [exerciseId]: {
              ...current,
              selectionsByQuestion: {
                ...current.selectionsByQuestion,
                [questionId]: optionId,
              },
            },
          },
        };
      });
    },
    setChooseRightAnswersSubmitted: (exerciseId, submitted) => {
      set((state) => {
        const current =
          state.chooseRightAnswersByExercise[exerciseId] ??
          EMPTY_CHOOSE_RIGHT_ANSWERS_SESSION;

        return {
          chooseRightAnswersByExercise: {
            ...state.chooseRightAnswersByExercise,
            [exerciseId]: {
              ...current,
              submitted,
            },
          },
        };
      });
    },
    resetChooseRightAnswersSession: (exerciseId) => {
      set((state) => ({
        chooseRightAnswersByExercise: {
          ...state.chooseRightAnswersByExercise,
          [exerciseId]: {
            selectionsByQuestion: {},
            submitted: false,
          },
        },
      }));
    },
  }),
);
