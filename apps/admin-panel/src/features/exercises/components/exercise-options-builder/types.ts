export type CanonicalOptionDraft = {
  zh: string;
  en: string;
  pinyin: string;
  order: string;
};

export type QuestionWithOptionsDraft = {
  zh: string;
  en: string;
  pinyin: string;
  order: number;
  answer: string;
  passageZh: string;
  passageEn: string;
  passagePinyin: string;
  questionPinyin: string;
  options: CanonicalOptionDraft[];
};

export type QuestionWithOptionsExampleDraft = {
  zh: string;
  en: string;
  pinyin: string;
  order: number;
  answer: string;
  passageZh: string;
  passageEn: string;
  passagePinyin: string;
  questionPinyin: string;
  options: CanonicalOptionDraft[];
};

export type QuestionWithAnswerDraft = {
  zh: string;
  en: string;
  pinyin: string;
  order: number;
  answer: string;
};

export type BankOptionsExampleDraft = {
  zh: string;
  en: string;
  pinyin: string;
  order: number;
  answer: string;
};

export type PictureDraft = {
  url: string;
  order: string;
};

export type PictureChoiceQuestionDraft = {
  zh: string;
  en: string;
  pinyin: string;
  order: number;
  answer: string;
};

export type PictureChoiceExampleDraft = {
  zh: string;
  en: string;
  pinyin: string;
  order: number;
  answer: string;
};

export type TrueFalseSentenceQuestionDraft = {
  sentenceZh: string;
  sentenceEn: string;
  sentencePinyin: string;
  zh: string;
  en: string;
  pinyin: string;
  order: number;
  answer: boolean;
};

export type TrueFalseSentenceExampleDraft = {
  sentenceZh: string;
  sentenceEn: string;
  sentencePinyin: string;
  zh: string;
  en: string;
  pinyin: string;
  order: number;
  answer: boolean;
};

export type TrueFalsePictureQuestionDraft = {
  zh: string;
  en: string;
  pinyin: string;
  order: number;
  answer: boolean;
  picture: string;
};

export type TrueFalsePictureExampleDraft = {
  zh: string;
  en: string;
  pinyin: string;
  order: number;
  answer: boolean;
  picture: string;
};

export type RearrangeWordDraft = {
  zh: string;
  en: string;
  pinyin: string;
  order: number;
};

export type RearrangeQuestionDraft = {
  order: number;
  sentenceZh: string;
  sentenceEn: string;
  sentencePinyin: string;
  words: RearrangeWordDraft[];
};
