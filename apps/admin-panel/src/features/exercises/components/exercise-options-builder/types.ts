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

export type ChooseRightAnswersSubQuestionDraft = {
  zh: string;
  en: string;
  questionPinyin: string;
  order: number;
  options: CanonicalOptionDraft[];
  answer: string;
};

export type ChooseRightAnswersPassageDraft = {
  order: number;
  passageZh: string;
  passageEn: string;
  passagePinyin: string;
  questions: ChooseRightAnswersSubQuestionDraft[];
};

export type ChooseRightAnswersPassageExampleDraft =
  ChooseRightAnswersPassageDraft;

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
  order: number | string;
};

export type RearrangeQuestionDraft = {
  order: number;
  sentenceZh: string;
  sentenceEn: string;
  sentencePinyin: string;
  answerOrder: string;
  words: RearrangeWordDraft[];
};

export type RearrangeExampleDraft = RearrangeQuestionDraft;

export type PictureToSentenceWordDraft = {
  zh: string;
  en: string;
  pinyin: string;
};

export type PictureToSentenceQuestionDraft = {
  order: number;
  picture: string;
  word: PictureToSentenceWordDraft;
  sentenceZh: string;
  sentenceEn: string;
  sentencePinyin: string;
};

export type PictureToSentenceExampleDraft = PictureToSentenceQuestionDraft;
