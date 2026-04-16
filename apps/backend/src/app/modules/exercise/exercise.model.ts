import mongoose, { Schema } from "mongoose";
import { EXERCISE_SECTIONS, EXERCISE_TYPES } from "./exercise.constant.js";
import { IExerciseDocument } from "./exercise.interface.js";

// ─── Base fields shared by all exercise types ─────────────────

const ExerciseBaseSchema = new Schema(
  {
    course: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    lesson: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    type: { type: String, enum: EXERCISE_TYPES, required: true },
    section: { type: String, enum: EXERCISE_SECTIONS, required: true },
    title: {
      zh: { type: String, required: true },
      en: { type: String, required: true },
    },
    order: { type: Number, required: true },
    example: { type: Schema.Types.Mixed },
    examples: { type: [Schema.Types.Mixed], default: [] },
  },
  {
    timestamps: true,
    discriminatorKey: "type",
    collection: "exercises",
  },
);

ExerciseBaseSchema.index({ lesson: 1, order: 1 });
ExerciseBaseSchema.index({ lesson: 1, type: 1 });
ExerciseBaseSchema.index({ lesson: 1, section: 1, order: 1 });
ExerciseBaseSchema.index({ course: 1, type: 1, order: 1 });

// ─── Base model ───────────────────────────────────────────────
export const ExerciseModel = mongoose.model<IExerciseDocument>(
  "Exercise",
  ExerciseBaseSchema,
);

const TrilingualSchema = new Schema(
  {
    zh: { type: String, required: true },
    en: { type: String, required: true },
    pinyin: { type: String, required: true },
  },
  { _id: false },
);

const OptionItemSchema = new Schema(
  {
    ...TrilingualSchema.obj,
    order: { type: String, required: true },
  },
  { _id: false },
);

const PictureItemSchema = new Schema(
  {
    url: { type: String, required: true },
    order: { type: String, required: true },
  },
  { _id: false },
);

const QuestionBaseSchema = new Schema(
  {
    ...TrilingualSchema.obj,
    order: { type: Number, required: true },
  },
  { _id: false },
);

const LegacyOptionSchema = new Schema(
  {
    id: String,
    text: String,
    imageUrl: String,
  },
  { _id: false },
);

function registerDiscriminator(type: string, schema: Schema) {
  if (!ExerciseModel.discriminators?.[type]) {
    ExerciseModel.discriminator(type, schema);
  }
}

// listen-choose-picture | read-choose-picture
registerDiscriminator(
  "listen-choose-picture",
  new Schema({
    audio: { type: String },
    pictures: { type: [PictureItemSchema], default: [] },
    questions: {
      type: [
        new Schema(
          {
            ...QuestionBaseSchema.obj,
            answer: { type: String, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },

    // Compatibility fields
    audioUrl: { type: String },
    imagePrompt: { type: String },
    options: { type: [LegacyOptionSchema], default: [] },
    correctOptionId: { type: String },
  }),
);
registerDiscriminator(
  "read-choose-picture",
  new Schema({
    pictures: { type: [PictureItemSchema], default: [] },
    questions: {
      type: [
        new Schema(
          {
            ...QuestionBaseSchema.obj,
            answer: { type: String, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },

    // Compatibility fields
    imagePrompt: { type: String },
    options: { type: [LegacyOptionSchema], default: [] },
    correctOptionId: { type: String },
  }),
);

// listen-decide-true-false-picture
registerDiscriminator(
  "listen-decide-true-false-picture",
  new Schema({
    audio: { type: String },
    questions: {
      type: [
        new Schema(
          {
            ...QuestionBaseSchema.obj,
            picture: { type: String },
            answer: { type: Boolean, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },

    // Compatibility fields
    audioUrl: { type: String },
    imageUrl: { type: String },
    isTrue: { type: Boolean },
  }),
);

// listen-decide-true-false-sentence | read-decide-true-false-sentence
registerDiscriminator(
  "listen-decide-true-false-sentence",
  new Schema({
    audio: { type: String },
    questions: {
      type: [
        new Schema(
          {
            ...QuestionBaseSchema.obj,
            sentenceZh: { type: String },
            sentenceEn: { type: String },
            sentencePinyin: { type: String },
            answer: { type: Boolean, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },

    // Compatibility fields
    audioUrl: { type: String },
    statement: { type: String },
    isTrue: { type: Boolean },
  }),
);
registerDiscriminator(
  "read-decide-true-false-sentence",
  new Schema({
    questions: {
      type: [
        new Schema(
          {
            ...QuestionBaseSchema.obj,
            sentenceZh: { type: String },
            sentenceEn: { type: String },
            sentencePinyin: { type: String },
            answer: { type: Boolean, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },

    // Compatibility fields
    statement: { type: String },
    isTrue: { type: Boolean },
  }),
);

// listen-choose-options | read-choose-options
for (const t of ["listen-choose-options", "read-choose-options"] as const) {
  registerDiscriminator(
    t,
    new Schema({
      audio: { type: String },
      questions: {
        type: [
          new Schema(
            {
              ...QuestionBaseSchema.obj,
              options: { type: [OptionItemSchema], default: [] },
              answer: { type: String, required: true },
              passageZh: { type: String },
              passageEn: { type: String },
              passagePinyin: { type: String },
              questionPinyin: { type: String },
            },
            { _id: false },
          ),
        ],
        default: [],
      },

      // Compatibility fields
      audioUrl: { type: String },
      question: { type: String },
      options: { type: [LegacyOptionSchema], default: [] },
      correctOptionId: { type: String },
    }),
  );
}

// choose-right-answers
registerDiscriminator(
  "choose-right-answers",
  new Schema({
    questions: {
      type: [
        new Schema(
          {
            zh: { type: String, required: true },
            en: { type: String, required: true },
            // Optional for compatibility: canonical payload uses questionPinyin.
            pinyin: { type: String },
            order: { type: Number, required: true },
            options: { type: [OptionItemSchema], default: [] },
            answer: { type: String, required: true },
            passageZh: { type: String },
            passageEn: { type: String },
            passagePinyin: { type: String },
            questionPinyin: { type: String },
          },
          { _id: false },
        ),
      ],
      default: [],
    },

    // Compatibility fields
    question: { type: String },
    options: { type: [LegacyOptionSchema], default: [] },
    correctOptionId: { type: String },
  }),
);

// fill-the-blanks
registerDiscriminator(
  "fill-the-blanks",
  new Schema({
    options: { type: [Schema.Types.Mixed], default: [] },
    questions: {
      type: [
        new Schema(
          {
            ...QuestionBaseSchema.obj,
            answer: { type: String, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },

    // Compatibility fields
    sentence: { type: String },
    correctAnswer: { type: String },
    legacyOptions: { type: [String], default: [] },
  }),
);

// match-sentences
registerDiscriminator(
  "match-sentences",
  new Schema({
    options: { type: [OptionItemSchema], default: [] },
    questions: {
      type: [
        new Schema(
          {
            ...QuestionBaseSchema.obj,
            answer: { type: String, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },

    // Compatibility fields
    pairs: {
      type: [
        new Schema(
          {
            left: { type: String },
            right: { type: String },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  }),
);

const RearrangePartSchema = new Schema(
  {
    zh: { type: String, required: true },
    en: { type: String },
    pinyin: { type: String },
    order: { type: Number, required: true },
  },
  { _id: false },
);

const RearrangeSentencePartSchema = new Schema(
  {
    zh: { type: String, required: true },
    en: { type: String },
    pinyin: { type: String },
    order: { type: Schema.Types.Mixed, required: true },
  },
  { _id: false },
);

registerDiscriminator(
  "rearrange-words",
  new Schema({
    questions: {
      type: [
        new Schema(
          {
            order: { type: Number, required: true },
            sentenceZh: { type: String },
            sentenceEn: { type: String },
            sentencePinyin: { type: String },
            words: {
              type: [RearrangePartSchema],
              default: [],
            },
          },
          { _id: false },
        ),
      ],
      default: [],
    },

    // Compatibility fields
    words: { type: [String], default: [] },
    correctOrder: { type: [String], default: [] },
  }),
);

registerDiscriminator(
  "rearrange-sentences",
  new Schema({
    questions: {
      type: [
        new Schema(
          {
            order: { type: Number, required: true },
            sentences: {
              type: [RearrangeSentencePartSchema],
              default: [],
            },
            answerOrder: {
              type: [Schema.Types.Mixed],
              default: [],
            },
            answerSequence: { type: String },
          },
          { _id: false },
        ),
      ],
      default: [],
    },

    // Compatibility fields
    words: { type: [String], default: [] },
    correctOrder: { type: [String], default: [] },
  }),
);

registerDiscriminator(
  "picture-to-sentence",
  new Schema({
    // Legacy compatibility for historical payloads that used a shared picture bank.
    pictures: { type: [PictureItemSchema], default: [] },
    questions: {
      type: [
        new Schema(
          {
            order: { type: Number, required: true },
            picture: { type: String, required: true },
            word: {
              type: new Schema(
                {
                  zh: { type: String, required: true },
                  en: { type: String },
                  pinyin: { type: String },
                },
                { _id: false },
              ),
              required: true,
            },
            // Legacy compatibility for historical payloads.
            zh: { type: String },
            en: { type: String },
            pinyin: { type: String },
            answer: { type: String },
            // Legacy compatibility for historical payloads.
            pictureOrders: { type: [String], default: [] },
            words: {
              type: [RearrangePartSchema],
              default: [],
            },
            sentenceZh: { type: String, required: true },
            sentenceEn: { type: String },
            sentencePinyin: { type: String },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  }),
);
