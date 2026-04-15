import { useMemo } from "react";
import type { IExercise } from "@repo/types";
import {
  RearrangeWordsPractice,
  type RearrangeWordsVisibility,
} from "../exercise-practice/RearrangeWordsPractice";
import { useExerciseTypeVisibility } from "@/stores/exerciseRendererPreferences.store";
import type { ExerciseRendererProps } from "./types";
import {
  resolveExerciseTitle,
  toArray,
  toPositiveOrder,
  toRecord,
  toText,
  type GenericRecord,
} from "./shared";
import {
  resolveRearrangeWordsExample,
  resolveRearrangeWordsQuestions,
  type RearrangeWordsQuestion,
} from "./rearrangeWords.shared";

type PictureOption = {
  id: string;
  url: string;
  caption?: string;
};

type PictureToSentenceWord = {
  zh: string;
  en?: string;
  pinyin?: string;
};

type PictureToSentenceEntry = {
  order: number;
  picture: string;
  word: PictureToSentenceWord;
  sentenceZh: string;
  sentenceEn?: string;
  sentencePinyin?: string;
};

const PICTURE_ORDERS = new Set(["A", "B", "C", "D", "E", "F"]);

function resolveTitle(exercise: IExercise): string {
  return resolveExerciseTitle(exercise, "Picture To Sentence");
}

function resolveWordFromRecord(
  record: GenericRecord,
): PictureToSentenceWord | null {
  const directWordRecord = toRecord(record.word);
  if (directWordRecord) {
    const directZh = toText(directWordRecord.zh);
    if (directZh) {
      return {
        zh: directZh,
        en: toText(directWordRecord.en),
        pinyin: toText(directWordRecord.pinyin),
      };
    }
  }

  // Backward compatibility for old payloads where words[] was used.
  const legacyWords = toArray(record.words)
    .map((entry) => toRecord(entry))
    .filter((entry): entry is GenericRecord => Boolean(entry));

  if (legacyWords.length > 0) {
    const firstWord = legacyWords[0] as GenericRecord;
    const firstZh = toText(firstWord.zh);

    if (firstZh) {
      return {
        zh: firstZh,
        en: toText(firstWord.en),
        pinyin: toText(firstWord.pinyin),
      };
    }
  }

  return null;
}

function toPictureToSentenceEntry(
  record: GenericRecord,
  fallbackOrder: number,
): PictureToSentenceEntry | null {
  const picture = toText(record.picture);
  const word = resolveWordFromRecord(record);

  if (!picture || !word?.zh) {
    return null;
  }

  const sentenceZh = toText(record.sentenceZh) ?? word.zh;

  return {
    order: toPositiveOrder(record.order, fallbackOrder),
    picture,
    word,
    sentenceZh,
    sentenceEn: toText(record.sentenceEn),
    sentencePinyin: toText(record.sentencePinyin),
  };
}

function resolveQuestionsFromNewContract(
  exercise: IExercise,
): PictureToSentenceEntry[] {
  const payload = exercise as unknown as GenericRecord;

  return toArray(payload.questions)
    .map((entry, index) => {
      const record = toRecord(entry);
      if (!record) {
        return null;
      }

      return toPictureToSentenceEntry(record, index + 1);
    })
    .filter((entry): entry is PictureToSentenceEntry => entry !== null)
    .sort((left, right) => left.order - right.order);
}

function resolveExampleFromNewContract(
  exercise: IExercise,
): PictureToSentenceEntry | null {
  const payload = exercise as unknown as GenericRecord;
  const examples = toArray(payload.examples);

  for (const [index, entry] of examples.entries()) {
    const record = toRecord(entry);
    if (!record) {
      continue;
    }

    const parsed = toPictureToSentenceEntry(record, index);
    if (parsed) {
      return {
        ...parsed,
        order: 0,
      };
    }
  }

  const singleExample = toRecord(payload.example);
  if (singleExample) {
    const parsed = toPictureToSentenceEntry(singleExample, 0);
    if (parsed) {
      return {
        ...parsed,
        order: 0,
      };
    }
  }

  return null;
}

function toRearrangeQuestionFromEntry(args: {
  exercise: IExercise;
  entry: PictureToSentenceEntry;
  keyPrefix: string;
  index: number;
}): RearrangeWordsQuestion {
  const { exercise, entry, keyPrefix, index } = args;
  const tokenId = `${exercise._id}-${keyPrefix}-q-${index + 1}-word-1`;

  return {
    id: `${exercise._id}-${keyPrefix}-q-${index + 1}`,
    order: entry.order,
    sentenceZh: entry.sentenceZh,
    sentencePinyin: entry.sentencePinyin,
    sentenceEnglish: entry.sentenceEn,
    tokens: [
      {
        id: tokenId,
        textZh: entry.word.zh,
        textPinyin: entry.word.pinyin,
        textEnglish: entry.word.en,
        order: 1,
      },
    ],
    correctTokenIds: [tokenId],
  };
}

function resolvePictures(exercise: IExercise): PictureOption[] {
  const payload = exercise as unknown as GenericRecord;
  const questions = resolveQuestionsFromNewContract(exercise);

  if (questions.length > 0) {
    return questions.map((question) => ({
      id: `Q${question.order}`,
      url: question.picture,
      caption: question.word.zh,
    }));
  }

  const pictures = toArray(payload.pictures);

  return pictures
    .map((entry) => {
      const record = toRecord(entry);
      if (!record) {
        return null;
      }

      const id = toText(record.order)?.toUpperCase();
      const url = toText(record.url);

      if (!id || !url || !PICTURE_ORDERS.has(id)) {
        return null;
      }

      return {
        id,
        url,
      };
    })
    .filter((entry): entry is PictureOption => entry !== null)
    .sort((left, right) => left.id.localeCompare(right.id));
}

export function PictureToSentenceRenderer({
  exercise,
  onAnswered,
  questionNumberStart,
}: ExerciseRendererProps) {
  const pictures = useMemo(() => resolvePictures(exercise), [exercise]);

  const newContractEntries = useMemo(
    () => resolveQuestionsFromNewContract(exercise),
    [exercise],
  );

  const questions = useMemo(() => {
    if (newContractEntries.length > 0) {
      return newContractEntries.map((entry, index) =>
        toRearrangeQuestionFromEntry({
          exercise,
          entry,
          keyPrefix: "picture-to-sentence",
          index,
        }),
      );
    }

    return resolveRearrangeWordsQuestions(exercise, "picture-to-sentence");
  }, [exercise, newContractEntries]);

  const exampleData = useMemo(() => {
    if (newContractEntries.length > 0) {
      const exampleEntry =
        resolveExampleFromNewContract(exercise) ??
        newContractEntries[0] ??
        null;

      if (!exampleEntry) {
        return {};
      }

      return {
        exampleQuestion: {
          ...toRearrangeQuestionFromEntry({
            exercise,
            entry: exampleEntry,
            keyPrefix: "picture-to-sentence-example",
            index: 0,
          }),
          id: `${exercise._id}-picture-to-sentence-example`,
          order: 0,
        },
      };
    }

    return resolveRearrangeWordsExample(
      exercise,
      questions[0],
      "picture-to-sentence",
    );
  }, [exercise, newContractEntries, questions]);

  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "picture-to-sentence",
    {
      showQuestion: true,
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  const resolvedVisibility: RearrangeWordsVisibility = {
    showSentence: visibility.showQuestion,
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    showAnswers: visibility.showAnswers,
  };

  return (
    <div className="grid gap-2">
      {pictures.length > 0 ? (
        <section className="rounded-md border border-stone-300 bg-white/95 p-2 shadow-sm dark:border-border dark:bg-card/95">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-600">
            Picture References
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {pictures.map((picture) => (
              <figure
                key={`${exercise._id}-picture-to-sentence-ref-${picture.id}`}
                className="overflow-hidden rounded-md border border-stone-200 bg-white dark:border-border dark:bg-card"
              >
                <div className="flex items-center justify-between gap-1 border-b border-stone-200 px-2 py-1 text-[11px] font-semibold text-stone-700 dark:border-border dark:text-foreground">
                  <span>{picture.id}</span>
                  {picture.caption ? (
                    <span className="truncate text-[10px] text-stone-500 dark:text-muted-foreground">
                      {picture.caption}
                    </span>
                  ) : null}
                </div>
                <img
                  src={picture.url}
                  alt={`Picture ${picture.id}`}
                  className="h-24 w-full object-cover"
                  loading="lazy"
                />
              </figure>
            ))}
          </div>
        </section>
      ) : null}

      <RearrangeWordsPractice
        exerciseId={exercise._id}
        title={resolveTitle(exercise)}
        subtitle="Use the picture and word hint to build the target sentence."
        questionNumberStart={questionNumberStart}
        questions={questions}
        exampleQuestion={exampleData.exampleQuestion}
        visibility={resolvedVisibility}
        onVisibilityChange={(patch) => {
          const nextPatch: Partial<{
            showQuestion: boolean;
            showPinyin: boolean;
            showEnglish: boolean;
            showAnswers: boolean;
          }> = {};

          if (typeof patch.showSentence === "boolean") {
            nextPatch.showQuestion = patch.showSentence;
          }

          if (typeof patch.showPinyin === "boolean") {
            nextPatch.showPinyin = patch.showPinyin;
          }

          if (typeof patch.showEnglish === "boolean") {
            nextPatch.showEnglish = patch.showEnglish;
          }

          if (typeof patch.showAnswers === "boolean") {
            nextPatch.showAnswers = patch.showAnswers;
          }

          setVisibility(nextPatch);
        }}
        onSubmitResult={(result) => {
          onAnswered(exercise._id, result.isCorrect);
        }}
      />
    </div>
  );
}
