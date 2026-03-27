import { Document, Types } from "mongoose";

export interface IGrammarExample {
  textZh: string;
  textEn: string;
  textPinyin: string;
  textAudio?: string;
  order: number;
}

export interface IGrammar {
  course: Types.ObjectId;
  lesson: Types.ObjectId;
  reading?: Types.ObjectId;
  title: string;
  order: number;
  explanation: string;
  structure: string;
  examples: IGrammarExample[];
}

export interface IGrammarDocument extends Document, IGrammar {
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreateGrammarInput extends Omit<
  IGrammar,
  "course" | "lesson" | "reading"
> {
  course: string;
  lesson: string;
  reading?: string;
}

export type IUpdateGrammarInput = Partial<ICreateGrammarInput>;
