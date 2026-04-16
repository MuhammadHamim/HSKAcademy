import { z } from "zod";
import { EXERCISE_SECTIONS } from "./exercise.constant.js";

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ObjectId");

const ExerciseOrderEnum = z.enum(["A", "B", "C", "D", "E", "F"]);
const ExerciseSectionSchema = z.enum(EXERCISE_SECTIONS);
const OptionalMediaUrlSchema = z.string().min(1).or(z.literal("")).optional();

const TrilingualSchema = z.object({
  zh: z.string().min(1),
  en: z.string().min(1),
  pinyin: z.string().optional(),
});

const OptionItemSchema = TrilingualSchema.extend({
  order: z.string().min(1),
});

const PictureItemSchema = z.object({
  url: OptionalMediaUrlSchema,
  order: ExerciseOrderEnum,
});

const QuestionBaseSchema = TrilingualSchema.extend({
  order: z.number().int().min(0),
});

const PictureChoiceQuestionSchema = QuestionBaseSchema.extend({
  answer: ExerciseOrderEnum,
});

const TrueFalsePictureQuestionSchema = QuestionBaseSchema.extend({
  picture: OptionalMediaUrlSchema,
  answer: z.boolean(),
});

const TrueFalseSentenceQuestionSchema = QuestionBaseSchema.extend({
  answer: z.boolean(),
});

const TrueFalseSentenceWithContextQuestionSchema =
  TrueFalseSentenceQuestionSchema.extend({
    sentenceZh: z.string().min(1),
    sentenceEn: z.string().min(1),
    sentencePinyin: z.string().optional(),
  });

const ChooseOptionsQuestionSchema = QuestionBaseSchema.extend({
  options: z.array(OptionItemSchema).min(2).max(6),
  answer: ExerciseOrderEnum,
  passageZh: z.string().min(1).optional(),
  passageEn: z.string().min(1).optional(),
  passagePinyin: z.string().optional(),
  questionPinyin: z.string().optional(),
});

const FillTheBlankQuestionSchema = QuestionBaseSchema.extend({
  answer: ExerciseOrderEnum,
});

const FillTheBlankOptionSchema = TrilingualSchema.extend({
  order: ExerciseOrderEnum,
});

const MatchSentencesQuestionSchema = QuestionBaseSchema.extend({
  answer: ExerciseOrderEnum,
});

const MatchSentencesExampleSchema = MatchSentencesQuestionSchema.extend({
  options: z
    .array(
      TrilingualSchema.extend({
        order: ExerciseOrderEnum,
      }),
    )
    .min(2)
    .max(6)
    .optional(),
});

const RearrangeOrderSchema = z.union([
  z.number().int().min(1),
  z
    .string()
    .trim()
    .regex(/^[A-Za-z]$/),
]);

const RearrangeOrderSequenceSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z](?:[\s,\-/]*[A-Za-z])*$/)
  .refine((value) => {
    const normalized = value.trim().toUpperCase();
    if (!normalized) {
      return false;
    }

    if (/^[A-Z]+$/.test(normalized)) {
      return normalized.length >= 2;
    }

    const tokens = normalized
      .split(/[\s,\-/]+/)
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);

    return tokens.length >= 2;
  });

const RearrangeAnswerOrderSchema = z.union([
  z.array(RearrangeOrderSchema).min(2),
  RearrangeOrderSequenceSchema,
]);

const RearrangePartSchema = z.object({
  zh: z.string().min(1),
  en: z.string().optional(),
  pinyin: z.string().optional(),
  order: z.number().int().min(1),
});

const RearrangeSentencePartSchema = RearrangePartSchema.extend({
  order: RearrangeOrderSchema,
});

const RearrangeWordsQuestionSchema = z.object({
  order: z.number().int().min(0),
  sentenceZh: z.string().min(1).optional(),
  sentenceEn: z.string().min(1).optional(),
  sentencePinyin: z.string().optional(),
  words: z.array(RearrangePartSchema).min(2),
});

const RearrangeSentencesQuestionSchema = z.object({
  order: z.number().int().min(0),
  sentences: z.array(RearrangeSentencePartSchema).min(2),
  answerOrder: RearrangeAnswerOrderSchema,
  answerSequence: RearrangeOrderSequenceSchema.optional(),
});

const PictureToSentenceWordSchema = z.object({
  zh: z.string().min(1),
  en: z.string().optional(),
  pinyin: z.string().optional(),
});

const PictureToSentenceQuestionSchema = z.object({
  order: z.number().int().min(0),
  picture: z.string().min(1),
  word: PictureToSentenceWordSchema,
  // Legacy compatibility for existing payloads.
  zh: z.string().optional(),
  en: z.string().optional(),
  pinyin: z.string().optional(),
  answer: ExerciseOrderEnum.optional(),
  pictureOrders: z.array(ExerciseOrderEnum).min(1).max(6).optional(),
  words: z.array(RearrangePartSchema).min(2).optional(),
  sentenceZh: z.string().min(1),
  sentenceEn: z.string().optional(),
  sentencePinyin: z.string().optional(),
});

const ChooseRightAnswersFlatQuestionSchema = z.object({
  passageZh: z.string().min(1),
  passageEn: z.string().min(1),
  passagePinyin: z.string().optional(),
  questionPinyin: z.string().optional(),
  zh: z.string().min(1),
  en: z.string().min(1),
  options: z.array(OptionItemSchema).min(2).max(6),
  answer: ExerciseOrderEnum,
  order: z.number().int().min(0),
});

const ChooseRightAnswersSubQuestionSchema = z.object({
  zh: z.string().min(1),
  en: z.string().min(1),
  questionPinyin: z.string().optional(),
  options: z.array(OptionItemSchema).min(2).max(6),
  answer: ExerciseOrderEnum,
  order: z.number().int().min(1),
});

const ChooseRightAnswersPassageSchema = z.object({
  order: z.number().int().min(0),
  passageZh: z.string().min(1),
  passageEn: z.string().min(1),
  passagePinyin: z.string().optional(),
  questions: z.array(ChooseRightAnswersSubQuestionSchema).min(1),
});

const ChooseRightAnswersEntrySchema = z.union([
  ChooseRightAnswersPassageSchema,
  ChooseRightAnswersFlatQuestionSchema,
]);

const ChooseRightAnswersExampleSchema = ChooseRightAnswersEntrySchema;

const ExerciseExampleSchema = z.union([
  PictureChoiceQuestionSchema,
  TrueFalsePictureQuestionSchema,
  TrueFalseSentenceWithContextQuestionSchema,
  TrueFalseSentenceQuestionSchema,
  ChooseOptionsQuestionSchema,
  FillTheBlankQuestionSchema,
  MatchSentencesExampleSchema,
  RearrangeWordsQuestionSchema,
  RearrangeSentencesQuestionSchema,
  PictureToSentenceQuestionSchema,
  ChooseRightAnswersExampleSchema,
]);

const ExerciseBaseBodySchema = z.object({
  course: objectIdSchema,
  lesson: objectIdSchema,
  section: ExerciseSectionSchema,
  title: z.object({
    zh: z.string().min(1),
    en: z.string().min(1),
  }),
  order: z.number().int().min(1),
  examples: z.array(ExerciseExampleSchema).optional(),
});

// Exercisedata canonical validators
const ListenChoosePictureV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("listen-choose-picture"),
  example: PictureChoiceQuestionSchema.optional(),
  audio: z.string().min(1).optional(),
  pictures: z.array(PictureItemSchema).min(2),
  questions: z.array(PictureChoiceQuestionSchema).min(1),
});

const ListenTrueFalsePictureV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("listen-decide-true-false-picture"),
  example: TrueFalsePictureQuestionSchema.optional(),
  audio: z.string().min(1).optional(),
  questions: z.array(TrueFalsePictureQuestionSchema).min(1),
});

const ListenTrueFalseSentenceV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("listen-decide-true-false-sentence"),
  example: TrueFalseSentenceWithContextQuestionSchema.optional(),
  audio: z.string().min(1).optional(),
  questions: z.array(TrueFalseSentenceWithContextQuestionSchema).min(1),
});

const ReadTrueFalseSentenceV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("read-decide-true-false-sentence"),
  example: TrueFalseSentenceWithContextQuestionSchema.optional(),
  questions: z.array(TrueFalseSentenceWithContextQuestionSchema).min(1),
});

const ListenChooseOptionsV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("listen-choose-options"),
  example: ChooseOptionsQuestionSchema.optional(),
  audio: z.string().min(1).optional(),
  questions: z.array(ChooseOptionsQuestionSchema).min(1),
});

const ReadChooseOptionsV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("read-choose-options"),
  example: ChooseOptionsQuestionSchema.optional(),
  questions: z.array(ChooseOptionsQuestionSchema).min(1),
});

const ReadChoosePictureV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("read-choose-picture"),
  example: PictureChoiceQuestionSchema.optional(),
  pictures: z.array(PictureItemSchema).min(2),
  questions: z.array(PictureChoiceQuestionSchema).min(1),
});

const FillTheBlanksV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("fill-the-blanks"),
  example: FillTheBlankQuestionSchema.optional(),
  options: z.array(FillTheBlankOptionSchema).min(1).max(6),
  questions: z.array(FillTheBlankQuestionSchema).min(1),
});

const MatchSentencesV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("match-sentences"),
  example: MatchSentencesExampleSchema.optional(),
  options: z
    .array(
      TrilingualSchema.extend({
        order: ExerciseOrderEnum,
      }),
    )
    .min(2)
    .max(6),
  questions: z.array(MatchSentencesQuestionSchema).min(1),
});

const RearrangeWordsV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("rearrange-words"),
  example: RearrangeWordsQuestionSchema.optional(),
  questions: z.array(RearrangeWordsQuestionSchema).min(1),
});

const RearrangeSentencesV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("rearrange-sentences"),
  example: RearrangeSentencesQuestionSchema.optional(),
  questions: z.array(RearrangeSentencesQuestionSchema).min(1),
});

const PictureToSentenceV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("picture-to-sentence"),
  example: PictureToSentenceQuestionSchema.optional(),
  // Legacy compatibility for existing payloads.
  pictures: z.array(PictureItemSchema).min(1).optional(),
  questions: z.array(PictureToSentenceQuestionSchema).min(1),
});

const ChooseRightAnswersV2 = ExerciseBaseBodySchema.extend({
  type: z.literal("choose-right-answers"),
  example: ChooseRightAnswersExampleSchema.optional(),
  questions: z.array(ChooseRightAnswersEntrySchema).min(1),
});

// Legacy compatibility validators
const LegacyOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().optional(),
  imageUrl: z.string().min(1).optional(),
});

const ListenChoosePictureLegacy = ExerciseBaseBodySchema.extend({
  type: z.literal("listen-choose-picture"),
  example: PictureChoiceQuestionSchema.optional(),
  audioUrl: z.string().min(1).optional(),
  imagePrompt: z.string().optional(),
  options: z.array(LegacyOptionSchema).min(2),
  correctOptionId: z.string().min(1),
});

const ReadChoosePictureLegacy = ExerciseBaseBodySchema.extend({
  type: z.literal("read-choose-picture"),
  example: PictureChoiceQuestionSchema.optional(),
  imagePrompt: z.string().optional(),
  options: z.array(LegacyOptionSchema).min(2),
  correctOptionId: z.string().min(1),
});

const ListenTrueFalsePictureLegacy = ExerciseBaseBodySchema.extend({
  type: z.literal("listen-decide-true-false-picture"),
  example: TrueFalsePictureQuestionSchema.optional(),
  audioUrl: z.string().min(1).optional(),
  imageUrl: OptionalMediaUrlSchema,
  isTrue: z.boolean(),
});

const ListenTrueFalseSentenceLegacy = ExerciseBaseBodySchema.extend({
  type: z.literal("listen-decide-true-false-sentence"),
  example: TrueFalseSentenceQuestionSchema.optional(),
  audioUrl: z.string().min(1).optional(),
  statement: z.string().min(1),
  isTrue: z.boolean(),
});

const ReadTrueFalseSentenceLegacy = ExerciseBaseBodySchema.extend({
  type: z.literal("read-decide-true-false-sentence"),
  example: TrueFalseSentenceQuestionSchema.optional(),
  statement: z.string().min(1),
  isTrue: z.boolean(),
});

const ListenChooseOptionsLegacy = ExerciseBaseBodySchema.extend({
  type: z.literal("listen-choose-options"),
  example: ChooseOptionsQuestionSchema.optional(),
  audioUrl: z.string().min(1).optional(),
  question: z.string().min(1),
  options: z.array(LegacyOptionSchema).min(2),
  correctOptionId: z.string().min(1),
});

const ReadChooseOptionsLegacy = ExerciseBaseBodySchema.extend({
  type: z.literal("read-choose-options"),
  example: ChooseOptionsQuestionSchema.optional(),
  question: z.string().min(1),
  options: z.array(LegacyOptionSchema).min(2),
  correctOptionId: z.string().min(1),
});

const FillBlanksLegacy = ExerciseBaseBodySchema.extend({
  type: z.literal("fill-the-blanks"),
  example: FillTheBlankQuestionSchema.optional(),
  sentence: z.string().min(1),
  options: z.array(z.string().min(1)).min(1).max(6),
  correctAnswer: ExerciseOrderEnum,
});

const MatchSentencesLegacy = ExerciseBaseBodySchema.extend({
  type: z.literal("match-sentences"),
  example: MatchSentencesExampleSchema.optional(),
  pairs: z
    .array(z.object({ left: z.string().min(1), right: z.string().min(1) }))
    .min(1),
});

const RearrangeWordsLegacy = ExerciseBaseBodySchema.extend({
  type: z.enum(["rearrange-words", "rearrange-sentences"]),
  example: RearrangeWordsQuestionSchema.optional(),
  words: z.array(z.string().min(1)).min(2),
  correctOrder: z.array(z.string().min(1)).min(2),
});

const ChooseRightAnswersLegacy = ExerciseBaseBodySchema.extend({
  type: z.literal("choose-right-answers"),
  example: ChooseRightAnswersExampleSchema.optional(),
  question: z.string().min(1),
  options: z.array(LegacyOptionSchema).min(2),
  correctOptionId: z.string().min(1),
});

const CreateExerciseBodyUnion = z.union([
  ListenChoosePictureV2,
  ListenTrueFalsePictureV2,
  ListenTrueFalseSentenceV2,
  ListenChooseOptionsV2,
  ReadChoosePictureV2,
  ReadTrueFalseSentenceV2,
  ReadChooseOptionsV2,
  FillTheBlanksV2,
  MatchSentencesV2,
  RearrangeWordsV2,
  RearrangeSentencesV2,
  PictureToSentenceV2,
  ChooseRightAnswersV2,

  ListenChoosePictureLegacy,
  ListenTrueFalsePictureLegacy,
  ListenTrueFalseSentenceLegacy,
  ListenChooseOptionsLegacy,
  ReadChoosePictureLegacy,
  ReadTrueFalseSentenceLegacy,
  ReadChooseOptionsLegacy,
  FillBlanksLegacy,
  MatchSentencesLegacy,
  RearrangeWordsLegacy,
  ChooseRightAnswersLegacy,
]);

export const CreateExerciseSchema = z.object({ body: CreateExerciseBodyUnion });

export const UpdateExerciseSchema = z.object({
  body: z
    .object({
      course: objectIdSchema.optional(),
      lesson: objectIdSchema.optional(),
      section: ExerciseSectionSchema.optional(),
      title: z
        .object({ zh: z.string().min(1), en: z.string().min(1) })
        .partial()
        .optional(),
      order: z.number().int().min(1).optional(),
      example: ExerciseExampleSchema.optional(),
      examples: z.array(ExerciseExampleSchema).optional(),
      type: z.string().optional(),
    })
    .passthrough(),
});

export const ParseRearrangeWordsAutoFillSchema = z.object({
  body: z.object({
    input: z.string().min(1),
  }),
});

export const ExerciseImportItemSchema = z
  .object({
    type: z.enum([
      "listen-choose-picture",
      "listen-decide-true-false-picture",
      "listen-decide-true-false-sentence",
      "listen-choose-options",
      "read-choose-picture",
      "read-decide-true-false-sentence",
      "read-choose-options",
      "fill-the-blanks",
      "match-sentences",
      "rearrange-words",
      "rearrange-sentences",
      "picture-to-sentence",
      "choose-right-answers",
    ]),
    section: ExerciseSectionSchema,
    title: z.object({ zh: z.string().min(1), en: z.string().min(1) }),
    order: z.number().int().min(1),
    example: ExerciseExampleSchema.optional(),
    examples: z.array(ExerciseExampleSchema).optional(),
  })
  .passthrough();
