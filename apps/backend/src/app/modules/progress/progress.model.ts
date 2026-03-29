import mongoose, { Schema, Document, Types } from "mongoose";

export const TRACKABLE_LESSON_TABS = [
  "vocabulary",
  "reading",
  "grammar",
  "characters",
  "flashcards",
  "exercises",
] as const;

export type TrackableLessonTab = (typeof TRACKABLE_LESSON_TABS)[number];

type CompletedTab = {
  lesson: Types.ObjectId;
  tab: string;
};

type ExerciseAttempt = {
  lesson: Types.ObjectId;
  exercise: Types.ObjectId;
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt: Date;
};

export type LessonExerciseAttempt = {
  exercise: Types.ObjectId;
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt: Date;
};

export type LessonProgressEntry = {
  lesson: Types.ObjectId;
  tabMask: number;
  markedCompleteAt?: Date;
  totalAttempts: number;
  totalCorrectAttempts: number;
  answeredExercises: number;
  lastAttemptAt?: Date;
  updatedAt: Date;
  exercises: LessonExerciseAttempt[];
};

export interface IProgressDocument extends Document {
  user: Types.ObjectId;
  course: Types.ObjectId;
  lastVisitedLesson?: Types.ObjectId;
  completedTabs: CompletedTab[];
  exerciseAttempts: ExerciseAttempt[];
  lessonProgress: LessonProgressEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const CompletedTabSchema = new Schema<CompletedTab>(
  {
    lesson: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    tab: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const ExerciseAttemptSchema = new Schema<ExerciseAttempt>(
  {
    lesson: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    exercise: { type: Schema.Types.ObjectId, ref: "Exercise", required: true },
    section: { type: String, required: true, trim: true },
    attempts: { type: Number, required: true, min: 1, default: 1 },
    correctAttempts: { type: Number, required: true, min: 0, default: 0 },
    lastResult: { type: Boolean, required: true },
    lastSubmittedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false },
);

const LessonExerciseAttemptSchema = new Schema<LessonExerciseAttempt>(
  {
    exercise: { type: Schema.Types.ObjectId, ref: "Exercise", required: true },
    section: { type: String, required: true, trim: true },
    attempts: { type: Number, required: true, min: 1, default: 1 },
    correctAttempts: { type: Number, required: true, min: 0, default: 0 },
    lastResult: { type: Boolean, required: true },
    lastSubmittedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false },
);

const LessonProgressSchema = new Schema<LessonProgressEntry>(
  {
    lesson: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    tabMask: { type: Number, required: true, min: 0, default: 0 },
    markedCompleteAt: { type: Date },
    totalAttempts: { type: Number, required: true, min: 0, default: 0 },
    totalCorrectAttempts: { type: Number, required: true, min: 0, default: 0 },
    answeredExercises: { type: Number, required: true, min: 0, default: 0 },
    lastAttemptAt: { type: Date },
    updatedAt: { type: Date, required: true, default: Date.now },
    exercises: { type: [LessonExerciseAttemptSchema], default: [] },
  },
  { _id: false },
);

const ProgressSchema = new Schema<IProgressDocument>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    course: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    lastVisitedLesson: { type: Schema.Types.ObjectId, ref: "Lesson" },
    completedTabs: { type: [CompletedTabSchema], default: [] },
    exerciseAttempts: { type: [ExerciseAttemptSchema], default: [] },
    lessonProgress: { type: [LessonProgressSchema], default: [] },
  },
  { timestamps: true },
);

ProgressSchema.index({ user: 1, course: 1 }, { unique: true });
ProgressSchema.index({ user: 1, updatedAt: -1 });
ProgressSchema.index({ user: 1, course: 1, "lessonProgress.lesson": 1 });

export const ProgressModel = mongoose.model<IProgressDocument>(
  "Progress",
  ProgressSchema,
);
