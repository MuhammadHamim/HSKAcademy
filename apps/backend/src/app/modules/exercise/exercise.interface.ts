import { Document, Types } from "mongoose";
import { EXERCISE_ORDER_CHOICES } from "./exercise.constant.js";
import type { ExerciseSection, ExerciseType } from "./exercise.constant.js";

export type ExerciseOrderChoice = (typeof EXERCISE_ORDER_CHOICES)[number];

export interface ITrilingual {
  zh: string;
  en: string;
  pinyin: string;
}

export interface IExerciseTitle {
  zh: string;
  en: string;
}

export interface IExerciseOption extends ITrilingual {
  order: string;
}

export interface IExercisePicture {
  url: string;
  order: ExerciseOrderChoice;
}

export interface IExerciseQuestionBase extends ITrilingual {
  order: number;
}

export interface IExerciseQuestionWithAnswer extends IExerciseQuestionBase {
  answer: string | boolean;
  picture?: string;
  sentenceZh?: string;
  sentenceEn?: string;
  sentencePinyin?: string;
  passageZh?: string;
  passageEn?: string;
  passagePinyin?: string;
  questionPinyin?: string;
  options?: IExerciseOption[];
}

export interface IExerciseRearrangeWord {
  zh: string;
  en?: string;
  pinyin: string;
  order: number | string;
}

export interface IExerciseRearrangeQuestion {
  order: number;
  sentenceZh?: string;
  sentenceEn?: string;
  sentencePinyin?: string;
  words?: IExerciseRearrangeWord[];
  sentences?: IExerciseRearrangeWord[];
  answerOrder?: Array<number | string> | string;
  answerSequence?: string;
}

export interface IExercisePictureToSentenceWord {
  zh: string;
  en?: string;
  pinyin?: string;
}

export interface IExercisePictureToSentenceQuestion {
  order: number;
  picture: string;
  word: IExercisePictureToSentenceWord;
  // Legacy fields kept optional for backward compatibility with existing data.
  answer?: ExerciseOrderChoice;
  pictureOrders?: ExerciseOrderChoice[];
  words?: IExerciseRearrangeWord[];
  zh?: string;
  en?: string;
  pinyin?: string;
  sentenceZh: string;
  sentenceEn?: string;
  sentencePinyin?: string;
}

export interface IExerciseRearrangeLearnerWord {
  id: string;
  zh: string;
  en: string;
  pinyin: string;
  order: number;
}

export interface IExerciseRearrangeLearnerQuestion {
  order: number;
  sentenceZh: string;
  sentenceEn: string;
  sentencePinyin: string;
  correctOrder: string[];
  wordBank: IExerciseRearrangeLearnerWord[];
}

export interface IExerciseChooseRightAnswerQuestion {
  zh: string;
  en: string;
  pinyin?: string;
  order: number;
  passageZh: string;
  passageEn: string;
  passagePinyin: string;
  questionPinyin: string;
  options: IExerciseOption[];
  answer: string;
}

export interface IExerciseChooseRightAnswerSubQuestion {
  zh: string;
  en: string;
  questionPinyin?: string;
  order: number;
  options: IExerciseOption[];
  answer: string;
}

export interface IExerciseChooseRightAnswerPassage {
  order: number;
  passageZh: string;
  passageEn: string;
  passagePinyin?: string;
  questions: IExerciseChooseRightAnswerSubQuestion[];
}

export type IExerciseQuestion =
  | IExerciseQuestionWithAnswer
  | IExerciseRearrangeQuestion
  | IExercisePictureToSentenceQuestion
  | IExerciseChooseRightAnswerQuestion
  | IExerciseChooseRightAnswerPassage;

export type IExerciseExample = IExerciseQuestion;

export interface IExercise {
  course: Types.ObjectId;
  lesson: Types.ObjectId;
  type: ExerciseType;
  section: ExerciseSection;
  title: IExerciseTitle;
  order: number;
  example?: IExerciseExample;
  examples?: IExerciseExample[];

  // Exercisedata-style canonical payload
  audio?: string;
  pictures?: IExercisePicture[];
  options?: IExerciseOption[];
  questions?: IExerciseQuestion[];

  // Compatibility payload for current learner/admin rendering
  audioUrl?: string;
  imagePrompt?: string;
  statement?: string;
  question?: string;
  correctOptionId?: string;
  sentence?: string;
  sentenceZh?: string;
  sentenceEn?: string;
  sentencePinyin?: string;
  correctAnswer?: string;
  pairs?: Array<{ left: string; right: string }>;
  words?: string[];
  correctOrder?: string[];
  rearrangeQuestions?: IExerciseRearrangeLearnerQuestion[];
  isTrue?: boolean;
}

export interface IExerciseDocument extends Document, IExercise {
  createdAt: Date;
  updatedAt: Date;
}

export type ICreateExerciseInput = Record<string, unknown>;
export type IUpdateExerciseInput = Partial<ICreateExerciseInput>;
