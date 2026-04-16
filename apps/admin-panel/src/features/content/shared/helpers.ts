import { pinyin } from "pinyin-pro";
import type {
  ExerciseSection,
  ExerciseType,
  ICourse,
  ILesson,
  LessonAudioGenerationJob,
  LessonAudioGenerationResult,
  IReading,
  ImportContentType,
} from "@repo/types";
import {
  EXERCISE_SECTIONS as SHARED_EXERCISE_SECTIONS,
  EXERCISE_TYPES as SHARED_EXERCISE_TYPES,
} from "@repo/types";

export type SelectOption = {
  value: string;
  label: string;
};

export function toPinyin(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";

  return pinyin(trimmed, {
    toneType: "symbol",
    type: "array",
    nonZh: "consecutive",
  })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function toCourseOptions(courses: ICourse[]): SelectOption[] {
  return courses.map((course) => ({
    value: course._id,
    label: `${course.slug} | ${course.titleEn}`,
  }));
}

export function toLessonOptions(lessons: ILesson[]): SelectOption[] {
  return lessons.map((lesson) => ({
    value: lesson._id,
    label: `L${lesson.order} | ${lesson.titleEn}`,
  }));
}

export function toReadingOptions(readings: IReading[]): SelectOption[] {
  return readings.map((reading) => ({
    value: reading._id,
    label: `#${reading.order} | ${reading.titleEn}`,
  }));
}

export function findCourseById(courses: ICourse[], courseId: string) {
  return courses.find((course) => course._id === courseId);
}

export function findLessonById(lessons: ILesson[], lessonId: string) {
  return lessons.find((lesson) => lesson._id === lessonId);
}

export function resolveLinkedId(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (!value || typeof value !== "object") {
    return "";
  }

  const maybeId = (value as { _id?: unknown })._id;
  return typeof maybeId === "string" ? maybeId : "";
}

type LinkedScopeSource = {
  course?: unknown;
  lesson?: unknown;
  reading?: unknown;
};

export type LinkedScopeIds = {
  courseId: string;
  lessonId: string;
  readingId: string;
};

export function resolveContentScopeIds(
  value: LinkedScopeSource,
): LinkedScopeIds {
  return {
    courseId: resolveLinkedId(value.course),
    lessonId: resolveLinkedId(value.lesson),
    readingId: resolveLinkedId(value.reading),
  };
}

export async function readJsonFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.readAsText(file);
  });
}

export async function readImportJsonText(
  payloadText: string,
  payloadFile: File | null,
) {
  if (payloadFile instanceof File) {
    return readJsonFile(payloadFile);
  }

  return payloadText;
}

export function parseJsonObject(input: string): Record<string, unknown> {
  const trimmed = input.trim();
  if (!trimmed) return {};

  const parsed: unknown = JSON.parse(trimmed);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("JSON payload must be an object");
  }

  return parsed as Record<string, unknown>;
}

export function extractImportItems(parsed: Record<string, unknown>) {
  if (Array.isArray(parsed.items)) {
    return parsed.items as Array<Record<string, unknown>>;
  }

  throw new Error("Import JSON must include an items array");
}

export async function copyText(text: string): Promise<void> {
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.clipboard?.writeText === "function"
  ) {
    await navigator.clipboard.writeText(text);
    return;
  }

  if (typeof document !== "undefined") {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";

    document.body.appendChild(textarea);
    textarea.select();

    let copied = false;
    try {
      copied = document.execCommand("copy");
    } finally {
      document.body.removeChild(textarea);
    }

    if (copied) {
      return;
    }
  }

  throw new Error("Clipboard copy is not available in this browser.");
}

export function formatFileSize(bytes: number | undefined): string {
  if (typeof bytes !== "number" || Number.isNaN(bytes) || bytes < 0) {
    return "Unknown size";
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unitIndex]}`;
}

export function formatLessonAudioGenerationSummary(
  result: LessonAudioGenerationResult,
) {
  const parts = [
    `${result.generated} generated`,
    `${result.reused} reused`,
    `${result.deduplicated} deduplicated`,
    `${result.updated} updated`,
    `${result.skipped} skipped`,
  ];

  if (result.failed > 0) {
    parts.push(`${result.failed} failed`);
  }

  return parts.join(" • ");
}

export function formatLessonAudioJobProgress(job: LessonAudioGenerationJob) {
  const { progress } = job;
  const scopeLabel =
    job.scope === "vocabulary"
      ? "Vocabulary"
      : job.scope === "reading-line"
        ? "Reading line"
        : "Grammar example";

  const baseParts = [
    `${scopeLabel} ${job.status}`,
    `${progress.processed}/${progress.total} processed`,
    `${progress.generated} generated`,
    `${progress.reused} reused`,
    `${progress.deduplicated} deduplicated`,
    `${progress.updated} updated`,
    `${progress.skipped} skipped`,
  ];

  if (progress.failed > 0) {
    baseParts.push(`${progress.failed} failed`);
  }

  return baseParts.join(" • ");
}

export function stringifyPrettyJson(value: unknown) {
  return JSON.stringify(value, null, 2);
}

const SYSTEM_PAYLOAD_KEYS = new Set(["_id", "__v", "createdAt", "updatedAt"]);

export function sanitizeAdminContentPayload<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAdminContentPayload(item)) as T;
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const cleaned: Record<string, unknown> = {};

  for (const [key, nested] of Object.entries(
    value as Record<string, unknown>,
  )) {
    if (SYSTEM_PAYLOAD_KEYS.has(key)) continue;
    cleaned[key] = sanitizeAdminContentPayload(nested);
  }

  return cleaned as T;
}

export function createBaseImportPayload(
  contentType: ImportContentType,
  course: ICourse,
  lesson: ILesson,
  items: Array<Record<string, unknown>>,
  dryRun: boolean,
) {
  return {
    schemaVersion: 1 as const,
    courseSlug: course.slug,
    lessonOrder: lesson.order,
    contentType,
    dryRun,
    items,
  };
}

function extractServerErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const data = payload as Record<string, unknown>;

  if (typeof data.message === "string" && data.message.trim().length > 0) {
    return data.message;
  }

  if (Array.isArray(data.errorSources)) {
    for (const source of data.errorSources) {
      if (!source || typeof source !== "object") {
        continue;
      }

      const message = (source as Record<string, unknown>).message;
      if (typeof message === "string" && message.trim().length > 0) {
        return message;
      }
    }
  }

  return null;
}

export function toErrorMessage(error: unknown): string {
  if (typeof error === "string" && error.trim().length > 0) {
    return error;
  }

  if (error && typeof error === "object") {
    const axiosLikeError = error as {
      message?: unknown;
      response?: { data?: unknown };
      data?: unknown;
    };

    const serverMessage =
      extractServerErrorMessage(axiosLikeError.response?.data) ??
      extractServerErrorMessage(axiosLikeError.data);

    if (serverMessage) {
      return serverMessage;
    }

    if (
      typeof axiosLikeError.message === "string" &&
      axiosLikeError.message.trim().length > 0
    ) {
      return axiosLikeError.message;
    }
  }

  if (error instanceof Error) return error.message;
  return "Something went wrong";
}

const ERROR_MESSAGE_PATTERN =
  /\b(error|failed|invalid|missing|required|not found|must|cannot)\b/i;

export function isErrorStatusMessage(message: string) {
  return ERROR_MESSAGE_PATTERN.test(message.trim());
}

export function getStatusBannerClass(message: string) {
  return isErrorStatusMessage(message)
    ? "admin-status-banner admin-status-banner-error"
    : "admin-status-banner admin-status-banner-success";
}

export const readingImportExample = {
  schemaVersion: 1,
  courseSlug: "hsk1",
  lessonOrder: 1,
  contentType: "reading",
  dryRun: false,
  items: [
    {
      titleZh: "1.1 Reading Title",
      titleEn: "Reading Title",
      titlePinyin: "ke wen biao ti",
      listeningUrl: "https://res.cloudinary.com/demo.mp3",
      order: 1,
      content: [
        {
          narrator: "A",
          textZh: "你好",
          textEn: "Hello",
          textPinyin: "ni hao",
          textAudio: "https://res.cloudinary.com/demo.mp3",
          order: 1,
        },
      ],
    },
  ],
} as const;

export const grammarImportExample = {
  schemaVersion: 1,
  courseSlug: "hsk1",
  lessonOrder: 1,
  contentType: "grammar",
  dryRun: false,
  items: [
    {
      reading: "optional-reading-id",
      title: "Using ma for yes/no questions",
      order: 1,
      explanation:
        "<p>Place <strong>ma</strong> at the end of a statement.</p>",
      structure: "Statement + ma?",
      examples: [
        {
          textZh: "你好吗？",
          textEn: "How are you?",
          textPinyin: "ni hao ma",
          textAudio: "https://res.cloudinary.com/demo.mp3",
          order: 1,
        },
      ],
    },
  ],
} as const;

export const vocabularyImportExample = {
  schemaVersion: 1,
  courseSlug: "hsk1",
  lessonOrder: 1,
  contentType: "vocabulary",
  dryRun: false,
  items: [
    {
      reading: "optional-reading-id",
      titleZh: "你好",
      pinyin: "ni hao",
      titleEn: "hello",
      partsOfSpeech: "interjection",
      audioUrl: "https://res.cloudinary.com/demo.mp3",
      order: 1,
    },
  ],
} as const;

export const exerciseImportExample = {
  schemaVersion: 1,
  courseSlug: "hsk1",
  lessonOrder: 1,
  contentType: "exercises",
  dryRun: false,
  items: [
    {
      type: "listen-choose-options",
      section: "Listening",
      title: { zh: "听力选择", en: "Listening Choice" },
      order: 1,
      questions: [
        {
          zh: "你好吗？",
          en: "How are you?",
          pinyin: "ni hao ma",
          order: 1,
          options: [
            {
              zh: "我很好",
              en: "I am good",
              pinyin: "wo hen hao",
              order: "A",
            },
            {
              zh: "谢谢",
              en: "Thanks",
              pinyin: "xie xie",
              order: "B",
            },
          ],
          answer: "A",
        },
      ],
    },
  ],
} as const;

export const EXERCISE_TYPES = SHARED_EXERCISE_TYPES;
export const EXERCISE_SECTIONS = SHARED_EXERCISE_SECTIONS;

export function getExerciseSectionByType(type: ExerciseType): ExerciseSection {
  if (type.startsWith("listen-")) {
    return "Listening";
  }

  if (type.startsWith("read-") || type === "choose-right-answers") {
    return "Reading";
  }

  return "Writing";
}

const exercisePayloadByType: Record<ExerciseType, Record<string, unknown>> = {
  "listen-choose-picture": {
    pictures: [
      { url: "https://example.com/pic-a.jpg", order: "A" },
      { url: "https://example.com/pic-b.jpg", order: "B" },
    ],
    example: {
      zh: "这是苹果。",
      en: "This is an apple.",
      pinyin: "zhe shi ping guo",
      order: 0,
      answer: "A",
    },
    questions: [
      {
        zh: "这是什么？",
        en: "What is this?",
        pinyin: "zhe shi shen me",
        order: 1,
        answer: "A",
      },
    ],
  },
  "listen-decide-true-false-picture": {
    example: {
      zh: "图片里有一只猫。",
      en: "There is a cat in the picture.",
      pinyin: "tu pian li you yi zhi mao",
      picture: "https://example.com/picture.jpg",
      order: 0,
      answer: true,
    },
    questions: [
      {
        zh: "图片里有一只猫。",
        en: "There is a cat in the picture.",
        pinyin: "tu pian li you yi zhi mao",
        picture: "https://example.com/picture.jpg",
        order: 1,
        answer: true,
      },
    ],
  },
  "listen-decide-true-false-sentence": {
    example: {
      sentenceZh: "明天我们八点出发。",
      sentenceEn: "We will leave at eight tomorrow.",
      sentencePinyin: "ming tian wo men ba dian chu fa",
      zh: "今天是星期一。",
      en: "Today is Monday.",
      pinyin: "jin tian shi xing qi yi",
      order: 0,
      answer: false,
    },
    questions: [
      {
        sentenceZh: "明天我们八点出发。",
        sentenceEn: "We will leave at eight tomorrow.",
        sentencePinyin: "ming tian wo men ba dian chu fa",
        zh: "今天是星期一。",
        en: "Today is Monday.",
        pinyin: "jin tian shi xing qi yi",
        order: 1,
        answer: false,
      },
    ],
  },
  "listen-choose-options": {
    example: {
      passageZh: "男：你叫什么名字？\n女：我叫李明。",
      passageEn: "Man: What is your name?\nWoman: My name is Li Ming.",
      passagePinyin: "nan: ni jiao shen me ming zi?\nnu: wo jiao li ming.",
      zh: "你叫什么名字？",
      en: "What is your name?",
      pinyin: "ni jiao shen me ming zi",
      order: 0,
      options: [
        {
          zh: "我叫李明",
          en: "My name is Li Ming",
          pinyin: "wo jiao li ming",
          order: "A",
        },
        {
          zh: "我很好",
          en: "I am good",
          pinyin: "wo hen hao",
          order: "B",
        },
      ],
      answer: "A",
    },
    questions: [
      {
        passageZh: "男：你叫什么名字？\n女：我叫李明。",
        passageEn: "Man: What is your name?\nWoman: My name is Li Ming.",
        passagePinyin: "nan: ni jiao shen me ming zi?\nnu: wo jiao li ming.",
        zh: "你叫什么名字？",
        en: "What is your name?",
        pinyin: "ni jiao shen me ming zi",
        order: 1,
        options: [
          {
            zh: "我叫李明",
            en: "My name is Li Ming",
            pinyin: "wo jiao li ming",
            order: "A",
          },
          {
            zh: "我很好",
            en: "I am good",
            pinyin: "wo hen hao",
            order: "B",
          },
        ],
        answer: "A",
      },
    ],
  },
  "read-choose-picture": {
    pictures: [
      { url: "https://example.com/pic-a.jpg", order: "A" },
      { url: "https://example.com/pic-b.jpg", order: "B" },
    ],
    example: {
      zh: "请选择苹果。",
      en: "Choose the apple.",
      pinyin: "qing xuan ze ping guo",
      order: 0,
      answer: "A",
    },
    questions: [
      {
        zh: "请选择苹果。",
        en: "Choose the apple.",
        pinyin: "qing xuan ze ping guo",
        order: 1,
        answer: "A",
      },
    ],
  },
  "read-decide-true-false-sentence": {
    example: {
      sentenceZh: "我今天不上课。",
      sentenceEn: "I do not have class today.",
      sentencePinyin: "wo jin tian bu shang ke",
      zh: "我今天不上课。",
      en: "I do not have class today.",
      pinyin: "wo jin tian bu shang ke",
      order: 0,
      answer: true,
    },
    questions: [
      {
        sentenceZh: "我今天不上课。",
        sentenceEn: "I do not have class today.",
        sentencePinyin: "wo jin tian bu shang ke",
        zh: "我今天不上课。",
        en: "I do not have class today.",
        pinyin: "wo jin tian bu shang ke",
        order: 1,
        answer: true,
      },
    ],
  },
  "read-choose-options": {
    example: {
      zh: "你住在哪儿？",
      en: "Where do you live?",
      pinyin: "ni zhu zai na er",
      order: 0,
      options: [
        {
          zh: "我住在北京",
          en: "I live in Beijing",
          pinyin: "wo zhu zai bei jing",
          order: "A",
        },
        {
          zh: "我喜欢音乐",
          en: "I like music",
          pinyin: "wo xi huan yin yue",
          order: "B",
        },
      ],
      answer: "A",
    },
    questions: [
      {
        zh: "你住在哪儿？",
        en: "Where do you live?",
        pinyin: "ni zhu zai na er",
        order: 1,
        options: [
          {
            zh: "我住在北京",
            en: "I live in Beijing",
            pinyin: "wo zhu zai bei jing",
            order: "A",
          },
          {
            zh: "我喜欢音乐",
            en: "I like music",
            pinyin: "wo xi huan yin yue",
            order: "B",
          },
        ],
        answer: "A",
      },
    ],
  },
  "fill-the-blanks": {
    options: [
      { zh: "去", en: "go", pinyin: "qu", order: "A" },
      { zh: "吃", en: "eat", pinyin: "chi", order: "B" },
    ],
    example: {
      zh: "我___学校。",
      en: "I ___ to school.",
      pinyin: "wo ___ xue xiao",
      order: 0,
      answer: "A",
    },
    questions: [
      {
        zh: "我___学校。",
        en: "I ___ to school.",
        pinyin: "wo ___ xue xiao",
        order: 1,
        answer: "A",
      },
    ],
  },
  "match-sentences": {
    options: [
      { zh: "你好", en: "Hello", pinyin: "ni hao", order: "A" },
      { zh: "谢谢", en: "Thank you", pinyin: "xie xie", order: "B" },
    ],
    example: {
      zh: "Hello",
      en: "Hello",
      pinyin: "hello",
      order: 0,
      answer: "A",
    },
    questions: [
      {
        zh: "Hello",
        en: "Hello",
        pinyin: "hello",
        order: 1,
        answer: "A",
      },
    ],
  },
  "rearrange-words": {
    example: {
      order: 0,
      sentenceZh: "我是在学校学习汉语。",
      sentenceEn: "I am studying Chinese at school.",
      sentencePinyin: "wo shi zai xue xiao xue xi han yu",
      words: [
        { zh: "我", en: "", pinyin: "wo", order: 1 },
        { zh: "是", en: "", pinyin: "shi", order: 2 },
        { zh: "在", en: "", pinyin: "zai", order: 3 },
        { zh: "学校", en: "", pinyin: "xue xiao", order: 4 },
        { zh: "学习", en: "", pinyin: "xue xi", order: 5 },
        { zh: "汉语", en: "", pinyin: "han yu", order: 6 },
      ],
    },
    questions: [
      {
        order: 1,
        sentenceZh: "我是在学校学习汉语。",
        sentenceEn: "I am studying Chinese at school.",
        sentencePinyin: "wo shi zai xue xiao xue xi han yu",
        words: [
          { zh: "我", en: "", pinyin: "wo", order: 1 },
          { zh: "是", en: "", pinyin: "shi", order: 2 },
          { zh: "在", en: "", pinyin: "zai", order: 3 },
          { zh: "学校", en: "", pinyin: "xue xiao", order: 4 },
          { zh: "学习", en: "", pinyin: "xue xi", order: 5 },
          { zh: "汉语", en: "", pinyin: "han yu", order: 6 },
        ],
      },
    ],
  },
  "rearrange-sentences": {
    example: {
      order: 0,
      sentences: [
        {
          zh: "虽然我很喜欢读书",
          en: "Although I really like reading",
          pinyin: "sui ran wo hen xi huan du shu",
          order: "A",
        },
        { zh: "然而", en: "however", pinyin: "ran er", order: "B" },
        {
          zh: "每个人的时间是有限的",
          en: "everyone has limited time",
          pinyin: "mei ge ren de shi jian shi you xian de",
          order: "C",
        },
      ],
      answerSequence: "BAC",
      answerOrder: ["B", "A", "C"],
    },
    questions: [
      {
        order: 1,
        sentences: [
          {
            zh: "虽然我很喜欢读书",
            en: "Although I really like reading",
            pinyin: "sui ran wo hen xi huan du shu",
            order: "A",
          },
          { zh: "然而", en: "however", pinyin: "ran er", order: "B" },
          {
            zh: "每个人的时间是有限的",
            en: "everyone has limited time",
            pinyin: "mei ge ren de shi jian shi you xian de",
            order: "C",
          },
        ],
        answerSequence: "BAC",
        answerOrder: ["B", "A", "C"],
      },
    ],
  },
  "picture-to-sentence": {
    example: {
      order: 0,
      picture: "image[[305, 253, 469, 354]]",
      word: { zh: "比赛", en: "match", pinyin: "bi sai" },
      sentenceZh: "比赛很精彩。",
      sentenceEn: "The match is very exciting.",
      sentencePinyin: "bi sai hen jing cai",
    },
    questions: [
      {
        order: 1,
        picture: "image[[120, 120, 260, 260]]",
        word: { zh: "家人", en: "family", pinyin: "jia ren" },
        sentenceZh: "家人一起看书。",
        sentenceEn: "The family reads books together.",
        sentencePinyin: "jia ren yi qi kan shu",
      },
      {
        order: 2,
        picture: "image[[305, 253, 469, 354]]",
        word: { zh: "比赛", en: "match", pinyin: "bi sai" },
        sentenceZh: "比赛很精彩。",
        sentenceEn: "The match is very exciting.",
        sentencePinyin: "bi sai hen jing cai",
      },
    ],
  },
  "choose-right-answers": {
    example: {
      order: 0,
      passageZh: "他是老师。",
      passageEn: "He is a teacher.",
      passagePinyin: "ta shi lao shi",
      questions: [
        {
          order: 1,
          questionPinyin: "ta shi shen me",
          zh: "他是什么？",
          en: "What is he?",
          options: [
            { zh: "老师", en: "teacher", pinyin: "lao shi", order: "A" },
            { zh: "学生", en: "student", pinyin: "xue sheng", order: "B" },
          ],
          answer: "A",
        },
      ],
    },
    questions: [
      {
        order: 1,
        passageZh: "他是老师。",
        passageEn: "He is a teacher.",
        passagePinyin: "ta shi lao shi",
        questions: [
          {
            order: 1,
            questionPinyin: "ta shi shen me",
            zh: "他是什么？",
            en: "What is he?",
            options: [
              { zh: "老师", en: "teacher", pinyin: "lao shi", order: "A" },
              { zh: "学生", en: "student", pinyin: "xue sheng", order: "B" },
            ],
            answer: "A",
          },
          {
            order: 2,
            questionPinyin: "ta de zhi ye shi shen me",
            zh: "他的职业是什么？",
            en: "What is his profession?",
            options: [
              { zh: "老师", en: "teacher", pinyin: "lao shi", order: "A" },
              { zh: "医生", en: "doctor", pinyin: "yi sheng", order: "B" },
            ],
            answer: "A",
          },
        ],
      },
    ],
  },
};

export function getExercisePayloadTemplate(type: ExerciseType) {
  const payload = exercisePayloadByType[type];
  const normalizedPayload: Record<string, unknown> = {
    ...payload,
  };

  const stripLegacyPinyinFields = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.map((entry) => stripLegacyPinyinFields(entry));
    }

    if (!value || typeof value !== "object") {
      return value;
    }

    const record = value as Record<string, unknown>;
    const nextRecord: Record<string, unknown> = {};

    for (const [key, entryValue] of Object.entries(record)) {
      if (
        key === "pinyin" ||
        key === "passagePinyin" ||
        key === "questionPinyin" ||
        key === "sentencePinyin"
      ) {
        continue;
      }

      nextRecord[key] = stripLegacyPinyinFields(entryValue);
    }

    return nextRecord;
  };

  const normalizedExamples = Array.isArray(payload.examples)
    ? payload.examples
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) => ({ ...(entry as Record<string, unknown>) }))
    : [];
  const directExample =
    payload.example && typeof payload.example === "object"
      ? ({ ...(payload.example as Record<string, unknown>) } as Record<
          string,
          unknown
        >)
      : {};

  if (
    normalizedExamples.length === 0 &&
    Object.keys(directExample).length > 0
  ) {
    normalizedExamples.push(directExample);
  }

  normalizedPayload.examples = normalizedExamples;

  delete normalizedPayload.example;

  return stringifyPrettyJson(
    stripLegacyPinyinFields(normalizedPayload) as Record<string, unknown>,
  );
}

export function getExerciseItemTemplate(type: ExerciseType) {
  const payloadTemplate = parseJsonObject(getExercisePayloadTemplate(type));

  return {
    type,
    section: getExerciseSectionByType(type),
    title: {
      zh: "示例题目",
      en: "Sample Exercise",
    },
    order: 1,
    ...payloadTemplate,
  };
}

export function getExerciseImportExampleByType(type: ExerciseType) {
  return {
    ...exerciseImportExample,
    items: [getExerciseItemTemplate(type)],
  };
}
