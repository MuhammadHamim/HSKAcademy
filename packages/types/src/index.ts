// ─── API Response Types ───────────────────────────────────────
export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: PaginationMeta;
}

export * from "./activity";
export * from "./vocabulary-lookup-index";

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  nextCursor?: string | null;
  hasMore?: boolean;
  paginationType?: "offset" | "cursor";
}

// ─── Common ───────────────────────────────────────────────────
export type ID = string;

export type PublishStatus = "published" | "draft";

// ─── Course ───────────────────────────────────────────────────
export interface ICourse {
  _id: ID;
  name: string;
  slug: string;
  level: number; // 1–9
  version: "HSK2.0" | "HSK3.0";
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  description: string;
  isPublished: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export type ICreateCourse = Omit<ICourse, "_id" | "createdAt" | "updatedAt">;
export type IUpdateCourse = Partial<ICreateCourse>;

// ─── Lesson ───────────────────────────────────────────────────
export type LessonType = "standard" | "workbook";

export interface ILesson {
  _id: ID;
  course: ID | ICourse;
  hskLevel?: number | null;
  slug: string;
  type: LessonType;
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  listeningAudioUrl?: string;
  listeningAudioUrls?: string[];
  order: number;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ICreateLesson = Omit<ILesson, "_id" | "createdAt" | "updatedAt">;
export type IUpdateLesson = Partial<ICreateLesson>;

// ─── Vocabulary ───────────────────────────────────────────────
export interface IVocabulary {
  _id: ID;
  course: ID;
  lesson: ID;
  reading?: ID;
  titleZh: string;
  pinyin: string;
  titleEn: string;
  partsOfSpeech: string;
  audioUrl?: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export type ICreateVocabulary = Omit<
  IVocabulary,
  "_id" | "createdAt" | "updatedAt"
>;
export type IUpdateVocabulary = Partial<ICreateVocabulary>;

// ─── Content Block (embedded in Reading) ─────────────────────
export interface IContentBlock {
  _id?: ID;
  narrator?: string;
  textZh: string;
  textEn: string;
  textPinyin: string;
  textAudio?: string;
  order: number;
}

export interface IReadingListeningAudioMeta {
  sourceFileName?: string;
  source?: string;
  purpose?: string;
  uploadScopeKey?: string;
  courseId?: ID;
  lessonOrder?: number;
  readingOrder?: number;
  cloudinaryPublicId?: string;
  assignedAt?: string;
}

// ─── Reading ──────────────────────────────────────────────────
export interface IReading {
  _id: ID;
  course: ID;
  lesson: ID;
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  listeningUrl?: string;
  listeningAudioMeta?: IReadingListeningAudioMeta;
  order: number;
  content: IContentBlock[];
  createdAt: string;
  updatedAt: string;
}

export type ICreateReading = Omit<IReading, "_id" | "createdAt" | "updatedAt">;
export type IUpdateReading = Partial<ICreateReading>;

// ─── Grammar ──────────────────────────────────────────────────
export interface IGrammarExample {
  textZh: string;
  textEn: string;
  textPinyin: string;
  textAudio?: string;
  order: number;
}

export interface IGrammar {
  _id: ID;
  course: ID;
  lesson: ID;
  reading?: ID;
  title: string;
  order: number;
  explanation: string;
  structure: string;
  examples: IGrammarExample[];
  createdAt: string;
  updatedAt: string;
}

export type ICreateGrammar = Omit<IGrammar, "_id" | "createdAt" | "updatedAt">;
export type IUpdateGrammar = Partial<ICreateGrammar>;

export type LessonAudioGenerationScope =
  | "vocabulary"
  | "reading-line"
  | "grammar-example";

export interface LessonAudioGenerationFailure {
  id: string;
  reason: string;
}

export interface LessonAudioGenerationResult {
  scope: LessonAudioGenerationScope;
  courseId: string;
  lessonId?: string;
  total: number;
  generated: number;
  reused: number;
  deduplicated: number;
  updated: number;
  skipped: number;
  failed: number;
  failures: LessonAudioGenerationFailure[];
}

export type LessonAudioGenerationJobStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed";

export interface LessonAudioGenerationJobProgress {
  total: number;
  processed: number;
  generated: number;
  reused: number;
  deduplicated: number;
  updated: number;
  skipped: number;
  failed: number;
}

export interface LessonAudioGenerationJob {
  jobId: string;
  scope: LessonAudioGenerationScope;
  courseId: string;
  lessonId?: string;
  voice?: string;
  forceRegenerate: boolean;
  status: LessonAudioGenerationJobStatus;
  progress: LessonAudioGenerationJobProgress;
  retryCount: number;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  result?: LessonAudioGenerationResult;
  error?: string;
}

// ─── Exercises ────────────────────────────────────────────────
export const EXERCISE_TYPES = [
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
] as const;

export type ExerciseType = (typeof EXERCISE_TYPES)[number];

export const EXERCISE_SECTIONS = ["Listening", "Reading", "Writing"] as const;

export type ExerciseSection = (typeof EXERCISE_SECTIONS)[number];

export interface ExerciseOption {
  id: string;
  text?: string;
  imageUrl?: string;
}

export interface ExerciseCanonicalOption {
  zh: string;
  en: string;
  pinyin: string;
  order: string;
}

export interface ExerciseCanonicalQuestionBase {
  zh: string;
  en: string;
  pinyin: string;
  order: number;
}

export interface ExerciseCanonicalWord {
  zh: string;
  en: string;
  pinyin: string;
  order: number | string;
}

export interface ExerciseRearrangeLearnerWord {
  id: string;
  zh: string;
  en: string;
  pinyin: string;
  order: number;
}

export interface ExerciseRearrangeLearnerQuestion {
  order: number;
  sentenceZh: string;
  sentenceEn: string;
  sentencePinyin: string;
  correctOrder: string[];
  wordBank: ExerciseRearrangeLearnerWord[];
}

export interface ExercisePictureToSentenceWord {
  zh: string;
  en?: string;
  pinyin?: string;
}

export interface ExercisePictureToSentenceQuestion {
  order: number;
  picture: string;
  word: ExercisePictureToSentenceWord;
  // Legacy compatibility for existing payloads.
  answer?: string;
  pictureOrders?: string[];
  words?: ExerciseCanonicalWord[];
  zh?: string;
  en?: string;
  pinyin?: string;
  sentenceZh: string;
  sentenceEn?: string;
  sentencePinyin?: string;
}

export type ExerciseExample =
  | (ExerciseCanonicalQuestionBase & {
      answer: string | boolean;
      picture?: string;
      options?: ExerciseCanonicalOption[];
      passageZh?: string;
      passageEn?: string;
      passagePinyin?: string;
      questionPinyin?: string;
      questions?: Array<Record<string, unknown>>;
    })
  | {
      order: number;
      picture?: string;
      word?: ExercisePictureToSentenceWord;
      zh?: string;
      en?: string;
      pinyin?: string;
      sentenceZh?: string;
      sentenceEn?: string;
      sentencePinyin?: string;
      answer?: string;
      pictureOrders?: string[];
      words?: ExerciseCanonicalWord[];
      sentences?: ExerciseCanonicalWord[];
      answerOrder?: Array<number | string> | string;
      answerSequence?: string;
      questions?: Array<Record<string, unknown>>;
    };

export interface ExerciseBase {
  _id: ID;
  course: ID;
  lesson: ID;
  type: ExerciseType;
  section: ExerciseSection;
  title: { zh: string; en: string };
  order: number;
  example?: ExerciseExample;
  examples?: ExerciseExample[];
  createdAt: string;
  updatedAt: string;
}

/** listen-choose-picture | read-choose-picture */
export interface ExercisePictureChoice extends ExerciseBase {
  type: "listen-choose-picture" | "read-choose-picture";
  audioUrl?: string;
  imagePrompt?: string;
  options: ExerciseOption[];
  correctOptionId: string;
}

/** listen-decide-true-false-picture */
export interface ExerciseTrueFalsePicture extends ExerciseBase {
  type: "listen-decide-true-false-picture";
  audioUrl?: string;
  imageUrl?: string;
  isTrue: boolean;
}

/** listen-decide-true-false-sentence | read-decide-true-false-sentence */
export interface ExerciseTrueFalseSentence extends ExerciseBase {
  type: "listen-decide-true-false-sentence" | "read-decide-true-false-sentence";
  audioUrl?: string;
  sentenceZh?: string;
  sentenceEn?: string;
  sentencePinyin?: string;
  statement: string;
  isTrue: boolean;
}

/** listen-choose-options | read-choose-options */
export interface ExerciseChooseOptions extends ExerciseBase {
  type: "listen-choose-options" | "read-choose-options";
  audioUrl?: string;
  question: string;
  options: ExerciseOption[];
  correctOptionId: string;
}

/** choose-right-answers */
export interface ExerciseChooseRightAnswers extends ExerciseBase {
  type: "choose-right-answers";
  // Legacy flat compatibility fields.
  question?: string;
  options?: ExerciseOption[];
  correctOptionId?: string;
  // Canonical grouped (passage -> nested questions) payload shape.
  questions?: Array<Record<string, unknown>>;
}

/** fill-the-blanks */
export interface ExerciseFillBlanks extends ExerciseBase {
  type: "fill-the-blanks";
  sentence: string; // uses `___` as placeholder
  options: string[];
  correctAnswer: string;
}

/** match-sentences */
export interface ExerciseMatchSentences extends ExerciseBase {
  type: "match-sentences";
  pairs: Array<{ left: string; right: string }>;
}

/** rearrange-words | rearrange-sentences */
export interface ExerciseRearrangeWords extends ExerciseBase {
  type: "rearrange-words" | "rearrange-sentences";
  words: string[];
  correctOrder: string[];
  sentenceZh?: string;
  sentenceEn?: string;
  sentencePinyin?: string;
  rearrangeQuestions?: ExerciseRearrangeLearnerQuestion[];
}

/** picture-to-sentence */
export interface ExercisePictureToSentence extends ExerciseBase {
  type: "picture-to-sentence";
  // Legacy compatibility for historical payloads.
  pictures?: Array<{ url: string; order: string }>;
  questions: ExercisePictureToSentenceQuestion[];
}

export interface ExerciseAutoFillResponse {
  type: ExerciseType;
  titleZh: string;
  titleEn: string;
  payloadPatch: Record<string, unknown>;
  summary: string;
}

/**
 * Admin endpoints can return canonical payload fields, compatibility fields,
 * or both. Keep this type permissive so admin tooling can safely edit mixed data.
 */
export interface IAdminExercise extends ExerciseBase {
  audio?: string;
  pictures?: Array<{ url: string; order: string }>;
  options?: ExerciseOption[] | ExerciseCanonicalOption[] | string[];
  questions?: Array<Record<string, unknown>>;

  audioUrl?: string;
  imagePrompt?: string;
  imageUrl?: string;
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
  answerOrder?: Array<number | string> | string;
  answerSequence?: string;
  isTrue?: boolean;
}

export type IExercise =
  | ExercisePictureChoice
  | ExerciseTrueFalsePicture
  | ExerciseTrueFalseSentence
  | ExerciseChooseOptions
  | ExerciseChooseRightAnswers
  | ExerciseFillBlanks
  | ExerciseMatchSentences
  | ExerciseRearrangeWords
  | ExercisePictureToSentence;

// ─── User ─────────────────────────────────────────────────────
export type UserRole = "admin" | "learner";
export type UserStatus = "active" | "inactive";
export type ManagerStatus = "none" | "pending" | "approved" | "revoked";
export type ThemePreference = "light" | "dark" | "system";
export type ChineseFontPreference = "default" | "simsun";

export interface IUser {
  _id: ID;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  managerStatus?: ManagerStatus;
  managerAccessRequestedAt?: string;
  managerAccessApprovedAt?: string;
  managerAccessApprovedBy?: string;
  themePreference?: ThemePreference;
  chineseFontPreference?: ChineseFontPreference;
  createdAt?: string;
  updatedAt?: string;
}

// ─── User Progress (foundation) ──────────────────────────────
export interface IUserProgress {
  _id: ID;
  user: ID;
  course: ID;
  lastVisitedLesson?: ID;
  completedTabs: Array<{ lesson: ID; tab: string }>;
  exerciseAttempts: Array<{
    lesson: ID;
    exercise: ID;
    section: string;
    attempts: number;
    correctAttempts: number;
    lastResult: boolean;
    lastSubmittedAt: string;
  }>;
  updatedAt: string;
}

export type ProgressTabKey =
  | "vocabulary"
  | "reading"
  | "grammar"
  | "characters"
  | "flashcards"
  | "exercises";

export interface IProgressLessonSummary {
  lesson: ID;
  tabMask: number;
  completedTabs: ProgressTabKey[];
  completedCount: number;
  totalTabs: number;
  percent: number;
  totalAttempts: number;
  totalCorrectAttempts: number;
  answeredExercises: number;
  lastAttemptAt?: string;
  markedCompleteAt?: string;
  updatedAt: string;
}

export interface IProgressCourseSummary {
  course: ID;
  lastVisitedLesson?: ID;
  lessons: IProgressLessonSummary[];
  updatedAt: string;
}

export interface IProgressLessonExerciseStats {
  exercise: ID;
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt: string;
}

export interface IProgressLessonDetail extends IProgressLessonSummary {
  course: ID;
  exercises: IProgressLessonExerciseStats[];
}

export interface ITrackLessonTabProgressPayload {
  course: ID;
  lesson: ID;
  tab: string;
  completed?: boolean;
}

export interface ITrackExerciseAttemptPayload {
  course: ID;
  lesson: ID;
  exercise: ID;
  section: string;
  correct: boolean;
}

export interface ITrackExerciseAttemptBatchItemPayload {
  exercise: ID;
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt?: string;
}

export interface ITrackExerciseAttemptBatchPayload {
  course: ID;
  lesson: ID;
  attempts: ITrackExerciseAttemptBatchItemPayload[];
}

export interface IMarkLessonCompletePayload {
  course: ID;
  lesson: ID;
  completed?: boolean;
}

// ─── Vocab Gym (lean progress payload) ──────────────────────
export type VocabGymOrderMode =
  | "lesson"
  | "random"
  | "alpha-asc"
  | "alpha-desc";

export type VocabGymFlashDirection = "zh-en" | "en-zh" | "pinyin-zh";

export type VocabGymSourceMode = "single-course" | "course-range" | "mixed";

export type VocabGymLessonSelectionMode =
  | "all"
  | "single"
  | "multiple"
  | "range";

export type VocabGymWordRating = "again" | "hard" | "good" | "easy";

export interface IVocabGymPracticeConfig {
  id: ID;
  name: string;
  targetCount: number;
  courseIds: ID[];
  lessonSelectionMode: VocabGymLessonSelectionMode;
  lessonIds: ID[];
  lessonRangeStartId?: ID | null;
  lessonRangeEndId?: ID | null;
  orderMode: VocabGymOrderMode;
  vocabularyOrder?: ID[];
  currentVocabularyId?: ID | null;
  wordRatings?: Record<ID, VocabGymWordRating>;
  direction: VocabGymFlashDirection;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IVocabGymSettings {
  reminderEnabled: boolean;
  reminderTimeHHmm: string;
  reminderTimezone: string;
  dailyLimit: number;
  orderMode: VocabGymOrderMode;
  sourceMode: VocabGymSourceMode;
  sourceCourseIds: ID[];
  flashDefaultDirection: VocabGymFlashDirection;
}

export interface IVocabGymTodayState {
  dateKey: string;
  plannedWordIds: ID[];
  completedWordIds: ID[];
  wrongWordIds: ID[];
  reminderSnoozedUntil: string | null;
  reminderLastShownDateKey: string | null;
}

export interface IVocabGymHistoryItem {
  dateKey: string;
  goalCount: number;
  completedCount: number;
  mode: "daily-dose" | "flash-flow" | "bootcamp";
  updatedAt: string;
}

export interface IVocabGymWeakQueueItem {
  wordId: ID;
  courseId: ID;
  lessonId: ID;
  score: number;
  updatedAt: string;
}

export interface IVocabGymWordReview {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  dueAt: string;
  lastReviewedAt: string;
  lastRating?: "again" | "hard" | "good" | "easy";
}

export interface IVocabGymStreakState {
  current: number;
  best: number;
  lastCompletedDateKey: string | null;
}

export interface IVocabGymCloudState {
  settings: IVocabGymSettings;
  today: IVocabGymTodayState;
  history14: IVocabGymHistoryItem[];
  streak: IVocabGymStreakState;
  weakQueue: IVocabGymWeakQueueItem[];
  practices: IVocabGymPracticeConfig[];
  wordReviews: Record<ID, IVocabGymWordReview>;
}

export interface LessonCharacter {
  char: string;
  pinyin?: string;
}

// ─── Auth ─────────────────────────────────────────────────────
export interface IAuthTokens {
  accessToken: string;
}

export interface ILoginPayload {
  email: string;
  password: string;
}

export interface IRegisterLearnerPayload {
  email: string;
  name: string;
  password: string;
  role?: "learner";
}

export interface IForgotPasswordPayload {
  email: string;
}

export interface IForgotPasswordResult {
  issued: boolean;
  resetToken?: string;
}

export interface IResetPasswordPayload {
  token: string;
  password: string;
}

export interface ICreateLearnerPayload {
  email: string;
  name: string;
  password: string;
}

export interface IUpdateLearnerPayload {
  email?: string;
  name?: string;
  status?: UserStatus;
  password?: string;
}

export const FEEDBACK_CATEGORIES = [
  "feature",
  "bug",
  "suggestion",
  "gratitude",
  "other",
] as const;

export const FEEDBACK_STATUSES = ["new", "reviewed", "resolved"] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export type FeedbackMessageAuthor = "learner" | "admin";

export interface IFeedbackMessage {
  id: string;
  author: FeedbackMessageAuthor;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface ILearnerFeedback {
  _id: ID;
  user: ID;
  userName: string;
  userEmail: string;
  category: FeedbackCategory;
  message: string;
  sourcePath?: string;
  status: FeedbackStatus;
  adminNote?: string;
  messages: IFeedbackMessage[];
  deletedAt?: string;
  deletedBy?: "learner" | "admin";
  lastLearnerActivityAt?: string;
  lastAdminActivityAt?: string;
  learnerLastReadAt?: string;
  adminLastReadAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ICreateLearnerFeedbackPayload {
  category: FeedbackCategory;
  message: string;
  sourcePath?: string;
}

export interface IUpdateFeedbackStatusPayload {
  status: FeedbackStatus;
  adminNote?: string;
}

export interface ICreateFeedbackMessagePayload {
  body: string;
}

export interface IAdminFeedbackUpdatePayload {
  status?: FeedbackStatus;
  adminNote?: string;
  reply?: string;
}

// ─── Direct support messages ─────────────────────────────────
export const SUPPORT_MESSAGE_MIN_LENGTH = 1;
export const SUPPORT_MESSAGE_MAX_LENGTH = 2000;
export const SUPPORT_MESSAGE_REPLY_DEFAULT = false;

export type SupportMessageAuthor = FeedbackMessageAuthor;

export interface ISupportMessage {
  id: string;
  author: SupportMessageAuthor;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface ISupportThread {
  _id: ID;
  user: ID;
  userName: string;
  userEmail: string;
  messages: ISupportMessage[];
  replyEnabled: boolean;
  learnerLastReadAt?: string;
  adminLastReadAt?: string;
  lastAdminMessageAt?: string;
  lastLearnerMessageAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ISendSupportMessagePayload {
  body: string;
}

// ─── JSON Import ─────────────────────────────────────────────
export type ImportContentType =
  | "vocabulary"
  | "reading"
  | "grammar"
  | "exercises";

export interface IImportPayload<T> {
  schemaVersion: number;
  courseSlug: string;
  lessonOrder: number;
  contentType: ImportContentType;
  dryRun?: boolean;
  items: T[];
}

export interface IImportResult {
  inserted: number;
  updated: number;
  skipped: number;
  errors: Array<{ index: number; message: string }>;
}

// ─── Dictionary Search ───────────────────────────────────────
export type DictionaryMatchType =
  | "exact-hanzi"
  | "exact-pinyin"
  | "tone-agnostic"
  | "pinyin-initials"
  | "partial-pinyin"
  | "english-exact"
  | "english-prefix"
  | "fuzzy";

export interface IDictionarySearchItem {
  id: ID;
  traditional: string;
  simplified: string;
  pinyinNumbered: string;
  pinyinToneAgnostic: string;
  englishDefinitions: string[];
  hskLevel?: number | null;
  score: number;
  matchType: DictionaryMatchType;
}

export interface IDictionarySearchResponse {
  query: string;
  limit: number;
  hskLevel?: number;
  source: "database" | "redis-cache" | "memory-cache" | "offline-cache";
  durationMs: number;
  totalCandidates: number;
  totalIndexedEntries: number;
  items: IDictionarySearchItem[];
}

export interface IDictionarySearchParams {
  query: string;
  limit?: number;
  hskLevel?: number;
}

export interface IDictionaryPreloadEntry {
  id: ID;
  traditional: string;
  simplified: string;
  pinyinNumbered: string;
  pinyinToneAgnostic: string;
  englishDefinitions: string[];
  hskLevel?: number | null;
}

export interface IDictionaryPreloadChunkResponse {
  cursor: number;
  nextCursor: number | null;
  limit: number;
  hskOnly: boolean;
  totalIndexedEntries: number;
  items: IDictionaryPreloadEntry[];
}
