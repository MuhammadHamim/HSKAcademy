import "reflect-metadata";
import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ExerciseType } from "@repo/types";
import { CourseModel } from "../src/app/modules/course/course.model.js";
import { LessonModel } from "../src/app/modules/lesson/lesson.model.js";
import { VocabularyModel } from "../src/app/modules/vocabulary/vocabulary.model.js";
import { ReadingModel } from "../src/app/modules/reading/reading.model.js";
import { GrammarModel } from "../src/app/modules/grammar/grammar.model.js";
import { ExerciseModel } from "../src/app/modules/exercise/exercise.model.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const MONGODB_URI =
  process.env.MONGODB_URI ?? "mongodb://localhost:27017/hsk-academy";

type SeedLesson = {
  order: number;
  slug: string;
  type: "standard" | "workbook";
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  vocabulary: Array<{
    order: number;
    titleZh: string;
    pinyin: string;
    titleEn: string;
    partsOfSpeech: string;
  }>;
  reading: {
    titleZh: string;
    titleEn: string;
    titlePinyin: string;
    content: Array<{
      narrator?: string;
      textZh: string;
      textEn: string;
      textPinyin: string;
      order: number;
    }>;
  };
  grammar: {
    title: string;
    structure: string;
    explanation: string;
    examples: Array<{
      textZh: string;
      textEn: string;
      textPinyin: string;
      order: number;
    }>;
  };
  includeExerciseShowcase?: boolean;
};

type SeedCourse = {
  slug: string;
  level: number;
  name: string;
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  description: string;
  order: number;
  lessons: SeedLesson[];
};

const seedCourses: SeedCourse[] = [
  {
    slug: "hsk1",
    level: 1,
    name: "HSK 1 Foundations",
    titleZh: "HSK 一级",
    titleEn: "HSK 1 Foundations",
    titlePinyin: "HSK yi ji",
    description: "Starter Chinese course with daily greetings and basics.",
    order: 1,
    lessons: [
      {
        order: 1,
        slug: "greetings-and-introductions",
        type: "standard",
        titleZh: "问候与介绍",
        titleEn: "Greetings and Introductions",
        titlePinyin: "wen hou yu jie shao",
        vocabulary: [
          {
            order: 1,
            titleZh: "你好",
            pinyin: "ni hao",
            titleEn: "hello",
            partsOfSpeech: "interjection",
          },
          {
            order: 2,
            titleZh: "我",
            pinyin: "wo",
            titleEn: "I / me",
            partsOfSpeech: "pronoun",
          },
          {
            order: 3,
            titleZh: "叫",
            pinyin: "jiao",
            titleEn: "to be called",
            partsOfSpeech: "verb",
          },
          {
            order: 4,
            titleZh: "名字",
            pinyin: "ming zi",
            titleEn: "name",
            partsOfSpeech: "noun",
          },
          {
            order: 5,
            titleZh: "很高兴",
            pinyin: "hen gao xing",
            titleEn: "very happy",
            partsOfSpeech: "adjective",
          },
        ],
        reading: {
          titleZh: "初次见面",
          titleEn: "First Meeting",
          titlePinyin: "chu ci jian mian",
          content: [
            {
              narrator: "A",
              textZh: "你好，我叫安娜。",
              textEn: "Hello, my name is Anna.",
              textPinyin: "ni hao, wo jiao an na",
              order: 1,
            },
            {
              narrator: "B",
              textZh: "你好，我叫李明。",
              textEn: "Hello, my name is Li Ming.",
              textPinyin: "ni hao, wo jiao li ming",
              order: 2,
            },
            {
              narrator: "A",
              textZh: "认识你很高兴。",
              textEn: "Nice to meet you.",
              textPinyin: "ren shi ni hen gao xing",
              order: 3,
            },
          ],
        },
        grammar: {
          title: "Self introduction with 叫",
          structure: "Subject + 叫 + Name",
          explanation:
            "Use 叫 to introduce your own name in simple and direct sentences.",
          examples: [
            {
              textZh: "我叫王华。",
              textEn: "My name is Wang Hua.",
              textPinyin: "wo jiao wang hua",
              order: 1,
            },
            {
              textZh: "他叫大卫。",
              textEn: "His name is David.",
              textPinyin: "ta jiao da wei",
              order: 2,
            },
          ],
        },
        includeExerciseShowcase: true,
      },
      {
        order: 2,
        slug: "numbers-and-age",
        type: "standard",
        titleZh: "数字和年龄",
        titleEn: "Numbers and Age",
        titlePinyin: "shu zi he nian ling",
        vocabulary: [
          {
            order: 1,
            titleZh: "一",
            pinyin: "yi",
            titleEn: "one",
            partsOfSpeech: "number",
          },
          {
            order: 2,
            titleZh: "二",
            pinyin: "er",
            titleEn: "two",
            partsOfSpeech: "number",
          },
          {
            order: 3,
            titleZh: "三",
            pinyin: "san",
            titleEn: "three",
            partsOfSpeech: "number",
          },
          {
            order: 4,
            titleZh: "岁",
            pinyin: "sui",
            titleEn: "years old",
            partsOfSpeech: "measure word",
          },
        ],
        reading: {
          titleZh: "你几岁",
          titleEn: "How old are you",
          titlePinyin: "ni ji sui",
          content: [
            {
              narrator: "A",
              textZh: "你几岁？",
              textEn: "How old are you?",
              textPinyin: "ni ji sui",
              order: 1,
            },
            {
              narrator: "B",
              textZh: "我二十岁。",
              textEn: "I am twenty years old.",
              textPinyin: "wo er shi sui",
              order: 2,
            },
          ],
        },
        grammar: {
          title: "Asking age",
          structure: "你 + 几 + 岁",
          explanation:
            "Use 几 before 岁 to ask someone's age in an informal context.",
          examples: [
            {
              textZh: "你弟弟几岁？",
              textEn: "How old is your younger brother?",
              textPinyin: "ni di di ji sui",
              order: 1,
            },
          ],
        },
      },
    ],
  },
  {
    slug: "hsk2",
    level: 2,
    name: "HSK 2 Daily Life",
    titleZh: "HSK 二级",
    titleEn: "HSK 2 Daily Life",
    titlePinyin: "HSK er ji",
    description: "Daily routines and practical communication.",
    order: 2,
    lessons: [
      {
        order: 1,
        slug: "shopping-and-prices",
        type: "standard",
        titleZh: "购物和价格",
        titleEn: "Shopping and Prices",
        titlePinyin: "gou wu he jia ge",
        vocabulary: [
          {
            order: 1,
            titleZh: "多少钱",
            pinyin: "duo shao qian",
            titleEn: "how much money",
            partsOfSpeech: "phrase",
          },
          {
            order: 2,
            titleZh: "便宜",
            pinyin: "pian yi",
            titleEn: "cheap",
            partsOfSpeech: "adjective",
          },
          {
            order: 3,
            titleZh: "贵",
            pinyin: "gui",
            titleEn: "expensive",
            partsOfSpeech: "adjective",
          },
        ],
        reading: {
          titleZh: "买水果",
          titleEn: "Buying Fruit",
          titlePinyin: "mai shui guo",
          content: [
            {
              narrator: "Customer",
              textZh: "苹果多少钱一斤？",
              textEn: "How much are apples per jin?",
              textPinyin: "ping guo duo shao qian yi jin",
              order: 1,
            },
            {
              narrator: "Seller",
              textZh: "今天很便宜。",
              textEn: "It is very cheap today.",
              textPinyin: "jin tian hen pian yi",
              order: 2,
            },
          ],
        },
        grammar: {
          title: "How much pattern",
          structure: "Noun + 多少钱",
          explanation: "Attach 多少钱 after a noun to ask for price.",
          examples: [
            {
              textZh: "这个手机多少钱？",
              textEn: "How much is this phone?",
              textPinyin: "zhe ge shou ji duo shao qian",
              order: 1,
            },
          ],
        },
      },
      {
        order: 2,
        slug: "daily-schedule",
        type: "workbook",
        titleZh: "日程安排",
        titleEn: "Daily Schedule",
        titlePinyin: "ri cheng an pai",
        vocabulary: [
          {
            order: 1,
            titleZh: "早上",
            pinyin: "zao shang",
            titleEn: "morning",
            partsOfSpeech: "noun",
          },
          {
            order: 2,
            titleZh: "晚上",
            pinyin: "wan shang",
            titleEn: "evening",
            partsOfSpeech: "noun",
          },
        ],
        reading: {
          titleZh: "我的一天",
          titleEn: "My Day",
          titlePinyin: "wo de yi tian",
          content: [
            {
              narrator: "Narrator",
              textZh: "我早上七点起床。",
              textEn: "I get up at seven in the morning.",
              textPinyin: "wo zao shang qi dian qi chuang",
              order: 1,
            },
            {
              narrator: "Narrator",
              textZh: "我晚上十点睡觉。",
              textEn: "I sleep at ten in the evening.",
              textPinyin: "wo wan shang shi dian shui jiao",
              order: 2,
            },
          ],
        },
        grammar: {
          title: "Time expression",
          structure: "Time + Verb",
          explanation: "Time words are usually placed before the verb phrase.",
          examples: [
            {
              textZh: "我下午学习汉语。",
              textEn: "I study Chinese in the afternoon.",
              textPinyin: "wo xia wu xue xi han yu",
              order: 1,
            },
          ],
        },
      },
    ],
  },
  {
    slug: "hsk3",
    level: 3,
    name: "HSK 3 Communication",
    titleZh: "HSK 三级",
    titleEn: "HSK 3 Communication",
    titlePinyin: "HSK san ji",
    description: "Intermediate speaking and contextual grammar.",
    order: 3,
    lessons: [
      {
        order: 1,
        slug: "travel-planning",
        type: "standard",
        titleZh: "旅行计划",
        titleEn: "Travel Planning",
        titlePinyin: "lu xing ji hua",
        vocabulary: [
          {
            order: 1,
            titleZh: "火车站",
            pinyin: "huo che zhan",
            titleEn: "train station",
            partsOfSpeech: "noun",
          },
          {
            order: 2,
            titleZh: "订票",
            pinyin: "ding piao",
            titleEn: "book tickets",
            partsOfSpeech: "verb",
          },
          {
            order: 3,
            titleZh: "出发",
            pinyin: "chu fa",
            titleEn: "depart",
            partsOfSpeech: "verb",
          },
        ],
        reading: {
          titleZh: "周末去上海",
          titleEn: "Going to Shanghai on Weekend",
          titlePinyin: "zhou mo qu shang hai",
          content: [
            {
              narrator: "A",
              textZh: "我们周末坐火车去上海。",
              textEn: "We will take a train to Shanghai this weekend.",
              textPinyin: "wo men zhou mo zuo huo che qu shang hai",
              order: 1,
            },
            {
              narrator: "B",
              textZh: "你已经订票了吗？",
              textEn: "Have you booked the tickets yet?",
              textPinyin: "ni yi jing ding piao le ma",
              order: 2,
            },
          ],
        },
        grammar: {
          title: "Already with 已经...了",
          structure: "已经 + Verb + 了",
          explanation:
            "Use 已经...了 to indicate an action has been completed.",
          examples: [
            {
              textZh: "我已经买了票。",
              textEn: "I have already bought tickets.",
              textPinyin: "wo yi jing mai le piao",
              order: 1,
            },
          ],
        },
      },
      {
        order: 2,
        slug: "health-and-wellness",
        type: "standard",
        titleZh: "健康与生活",
        titleEn: "Health and Wellness",
        titlePinyin: "jian kang yu sheng huo",
        vocabulary: [
          {
            order: 1,
            titleZh: "运动",
            pinyin: "yun dong",
            titleEn: "exercise",
            partsOfSpeech: "verb",
          },
          {
            order: 2,
            titleZh: "习惯",
            pinyin: "xi guan",
            titleEn: "habit",
            partsOfSpeech: "noun",
          },
        ],
        reading: {
          titleZh: "保持健康",
          titleEn: "Staying Healthy",
          titlePinyin: "bao chi jian kang",
          content: [
            {
              narrator: "Narrator",
              textZh: "每天运动是好习惯。",
              textEn: "Exercising every day is a good habit.",
              textPinyin: "mei tian yun dong shi hao xi guan",
              order: 1,
            },
          ],
        },
        grammar: {
          title: "Nominal sentence with 是",
          structure: "A 是 B",
          explanation: "Link subject and predicate nouns with 是.",
          examples: [
            {
              textZh: "早睡早起是好习惯。",
              textEn: "Sleeping early and waking early is a good habit.",
              textPinyin: "zao shui zao qi shi hao xi guan",
              order: 1,
            },
          ],
        },
      },
    ],
  },
];

function buildExerciseShowcase() {
  const section = "Listening";

  const getSectionByType = (type: ExerciseType) => {
    if (type.startsWith("listen-")) {
      return "Listening";
    }

    if (type.startsWith("read-") || type === "choose-right-answers") {
      return "Reading";
    }

    return "Writing";
  };

  const exercises: Array<Record<string, unknown>> = [
    {
      type: "listen-choose-picture" satisfies ExerciseType,
      section,
      order: 1,
      title: { zh: "听音选图", en: "Listen and choose the picture" },
      audio: "tts://ni-hao",
      pictures: [
        { url: "https://example.com/exercises/hello.jpg", order: "A" },
        { url: "https://example.com/exercises/goodbye.jpg", order: "B" },
      ],
      questions: [
        {
          zh: "请选择“你好”对应的图片。",
          en: "Choose the picture for 'hello'.",
          pinyin: "qing xuan ze ni hao dui ying de tu pian",
          order: 1,
          answer: "A",
        },
      ],
      example: {
        zh: "示例：请选“你好”对应图片。",
        en: "Example: choose the picture for hello.",
        pinyin: "shi li qing xuan ni hao dui ying tu pian",
        order: 0,
        answer: "A",
      },
    },
    {
      type: "listen-decide-true-false-picture" satisfies ExerciseType,
      section,
      order: 2,
      title: { zh: "判断正误", en: "True or False with image" },
      audio: "tts://truth-false-picture",
      questions: [
        {
          zh: "这张图表示“你好”。",
          en: "This picture means 'hello'.",
          pinyin: "zhe zhang tu biao shi ni hao",
          order: 1,
          picture: "https://example.com/exercises/hello.jpg",
          answer: true,
        },
      ],
      example: {
        zh: "示例：这张图表示“你好”。",
        en: "Example: this picture means hello.",
        pinyin: "shi li zhe zhang tu biao shi ni hao",
        order: 0,
        picture: "https://example.com/exercises/hello.jpg",
        answer: true,
      },
    },
    {
      type: "listen-decide-true-false-sentence" satisfies ExerciseType,
      section,
      order: 3,
      title: { zh: "听句子判断", en: "True or False sentence" },
      audio: "tts://wo-jiao-li-ming",
      questions: [
        {
          sentenceZh: "他说：我叫李明。",
          sentenceEn: "He says: My name is Li Ming.",
          sentencePinyin: "ta shuo wo jiao li ming",
          zh: "他说：我叫李明。",
          en: "He says: My name is Li Ming.",
          pinyin: "ta shuo wo jiao li ming",
          order: 1,
          answer: true,
        },
      ],
      example: {
        sentenceZh: "示例：他说“我叫李明”。",
        sentenceEn: "Example: he says, my name is Li Ming.",
        sentencePinyin: "shi li ta shuo wo jiao li ming",
        zh: "示例：他说“我叫李明”。",
        en: "Example: he says, my name is Li Ming.",
        pinyin: "shi li ta shuo wo jiao li ming",
        order: 0,
        answer: true,
      },
    },
    {
      type: "listen-choose-options" satisfies ExerciseType,
      section,
      order: 4,
      title: { zh: "听音选项", en: "Listen and choose" },
      audio: "tts://ni-hao-choice",
      questions: [
        {
          zh: "“你好”的意思是什么？",
          en: "What does 你好 mean?",
          pinyin: "ni hao de yi si shi shen me",
          order: 1,
          options: [
            { zh: "你好", en: "Hello", pinyin: "ni hao", order: "A" },
            { zh: "谢谢", en: "Thank you", pinyin: "xie xie", order: "B" },
            { zh: "再见", en: "Goodbye", pinyin: "zai jian", order: "C" },
          ],
          answer: "A",
        },
      ],
      example: {
        zh: "“你好”的意思是什么？",
        en: "What does 你好 mean?",
        pinyin: "ni hao de yi si shi shen me",
        order: 0,
        options: [
          { zh: "你好", en: "Hello", pinyin: "ni hao", order: "A" },
          { zh: "谢谢", en: "Thank you", pinyin: "xie xie", order: "B" },
          { zh: "再见", en: "Goodbye", pinyin: "zai jian", order: "C" },
        ],
        answer: "A",
      },
    },
    {
      type: "read-choose-picture" satisfies ExerciseType,
      section,
      order: 5,
      title: { zh: "阅读选图", en: "Read and choose picture" },
      pictures: [
        { url: "https://example.com/exercises/apple.jpg", order: "A" },
        { url: "https://example.com/exercises/banana.jpg", order: "B" },
      ],
      questions: [
        {
          zh: "请选择“苹果”对应的图片。",
          en: "Choose the picture for apple.",
          pinyin: "qing xuan ze ping guo dui ying de tu pian",
          order: 1,
          answer: "A",
        },
      ],
      example: {
        zh: "示例：请选择“苹果”对应图片。",
        en: "Example: choose the picture for apple.",
        pinyin: "shi li qing xuan ping guo dui ying tu pian",
        order: 0,
        answer: "A",
      },
    },
    {
      type: "read-decide-true-false-sentence" satisfies ExerciseType,
      section,
      order: 6,
      title: { zh: "阅读判断", en: "Read true or false" },
      questions: [
        {
          sentenceZh: "我叫安娜。",
          sentenceEn: "My name is Anna.",
          sentencePinyin: "wo jiao an na",
          zh: "我叫安娜。",
          en: "My name is Anna.",
          pinyin: "wo jiao an na",
          order: 1,
          answer: true,
        },
      ],
      example: {
        sentenceZh: "示例：我叫安娜。",
        sentenceEn: "Example: my name is Anna.",
        sentencePinyin: "shi li wo jiao an na",
        zh: "示例：我叫安娜。",
        en: "Example: my name is Anna.",
        pinyin: "shi li wo jiao an na",
        order: 0,
        answer: true,
      },
    },
    {
      type: "read-choose-options" satisfies ExerciseType,
      section,
      order: 7,
      title: { zh: "阅读选项", en: "Read and choose" },
      questions: [
        {
          zh: "哪个词是问候语？",
          en: "Which word is a greeting?",
          pinyin: "na ge ci shi wen hou yu",
          order: 1,
          options: [
            { zh: "你好", en: "hello", pinyin: "ni hao", order: "A" },
            { zh: "谢谢", en: "thank you", pinyin: "xie xie", order: "B" },
            { zh: "苹果", en: "apple", pinyin: "ping guo", order: "C" },
          ],
          answer: "A",
        },
      ],
      example: {
        zh: "哪个词是问候语？",
        en: "Which word is a greeting?",
        pinyin: "na ge ci shi wen hou yu",
        order: 0,
        options: [
          { zh: "你好", en: "hello", pinyin: "ni hao", order: "A" },
          { zh: "谢谢", en: "thank you", pinyin: "xie xie", order: "B" },
          { zh: "苹果", en: "apple", pinyin: "ping guo", order: "C" },
        ],
        answer: "A",
      },
    },
    {
      type: "fill-the-blanks" satisfies ExerciseType,
      section,
      order: 8,
      title: { zh: "填空", en: "Fill in the blank" },
      options: [
        { zh: "叫", en: "be called", pinyin: "jiao", order: "A" },
        { zh: "是", en: "be", pinyin: "shi", order: "B" },
      ],
      questions: [
        {
          zh: "我___李明。",
          en: "I am called Li Ming.",
          pinyin: "wo ___ li ming",
          order: 1,
          answer: "A",
        },
      ],
      example: {
        zh: "示例：我___李明。",
        en: "Example: I am called Li Ming.",
        pinyin: "shi li wo ___ li ming",
        order: 0,
        answer: "A",
      },
    },
    {
      type: "match-sentences" satisfies ExerciseType,
      section,
      order: 9,
      title: { zh: "配对句子", en: "Match sentences" },
      options: [
        { zh: "Hello", en: "Hello", pinyin: "hello", order: "A" },
        { zh: "Thank you", en: "Thank you", pinyin: "thank you", order: "B" },
      ],
      questions: [
        {
          zh: "你好",
          en: "hello",
          pinyin: "ni hao",
          order: 1,
          answer: "A",
        },
        {
          zh: "谢谢",
          en: "thank you",
          pinyin: "xie xie",
          order: 2,
          answer: "B",
        },
      ],
      example: {
        zh: "你好",
        en: "hello",
        pinyin: "ni hao",
        order: 0,
        answer: "A",
      },
    },
    {
      type: "rearrange-words" satisfies ExerciseType,
      section,
      order: 10,
      title: { zh: "排序", en: "Rearrange words" },
      questions: [
        {
          order: 1,
          words: [
            { zh: "我", en: "I", pinyin: "wo", order: 1 },
            { zh: "叫", en: "am called", pinyin: "jiao", order: 2 },
            { zh: "安娜", en: "Anna", pinyin: "an na", order: 3 },
          ],
        },
      ],
      example: {
        order: 0,
        words: [
          { zh: "我", en: "I", pinyin: "wo", order: 1 },
          { zh: "叫", en: "am called", pinyin: "jiao", order: 2 },
          { zh: "安娜", en: "Anna", pinyin: "an na", order: 3 },
        ],
      },
    },
    {
      type: "choose-right-answers" satisfies ExerciseType,
      section,
      order: 11,
      title: { zh: "选择正确答案", en: "Choose right answer" },
      questions: [
        {
          passageZh: "我叫安娜。",
          passageEn: "My name is Anna.",
          passagePinyin: "wo jiao an na",
          questionPinyin: "na ge ju zi shi zi wo jie shao",
          zh: "哪个句子是自我介绍？",
          en: "Which sentence introduces yourself?",
          options: [
            {
              zh: "我叫安娜",
              en: "My name is Anna",
              pinyin: "wo jiao an na",
              order: "A",
            },
            {
              zh: "你叫什么",
              en: "What is your name",
              pinyin: "ni jiao shen me",
              order: "B",
            },
            { zh: "谢谢你", en: "Thank you", pinyin: "xie xie ni", order: "C" },
          ],
          answer: "A",
          order: 1,
        },
      ],
      example: {
        passageZh: "我叫安娜。",
        passageEn: "My name is Anna.",
        passagePinyin: "wo jiao an na",
        questionPinyin: "na ge ju zi shi zi wo jie shao",
        zh: "哪个句子是自我介绍？",
        en: "Which sentence introduces yourself?",
        options: [
          {
            zh: "我叫安娜",
            en: "My name is Anna",
            pinyin: "wo jiao an na",
            order: "A",
          },
          {
            zh: "你叫什么",
            en: "What is your name",
            pinyin: "ni jiao shen me",
            order: "B",
          },
          { zh: "谢谢你", en: "Thank you", pinyin: "xie xie ni", order: "C" },
        ],
        answer: "A",
        order: 0,
      },
    },
  ];

  return exercises.map((exercise) => {
    const type = exercise.type as ExerciseType;
    return {
      ...exercise,
      section: getSectionByType(type),
    };
  });
}

async function seed() {
  await mongoose.connect(MONGODB_URI);
  console.log("Connected to MongoDB");

  for (const courseSeed of seedCourses) {
    const course = await CourseModel.findOneAndUpdate(
      { slug: courseSeed.slug },
      {
        $set: {
          name: courseSeed.name,
          slug: courseSeed.slug,
          level: courseSeed.level,
          titleZh: courseSeed.titleZh,
          titleEn: courseSeed.titleEn,
          titlePinyin: courseSeed.titlePinyin,
          description: courseSeed.description,
          order: courseSeed.order,
          isPublished: true,
        },
      },
      {
        upsert: true,
        returnDocument: "after",
        setDefaultsOnInsert: true,
        runValidators: true,
      },
    ).exec();

    if (!course) {
      throw new Error(`Unable to create or update course '${courseSeed.slug}'`);
    }

    console.log(`Seeded course: ${course.titleEn}`);

    for (const lessonSeed of courseSeed.lessons) {
      const lesson = await LessonModel.findOneAndUpdate(
        { course: course._id, order: lessonSeed.order },
        {
          $set: {
            course: course._id,
            slug: lessonSeed.slug,
            type: lessonSeed.type,
            titleZh: lessonSeed.titleZh,
            titleEn: lessonSeed.titleEn,
            titlePinyin: lessonSeed.titlePinyin,
            order: lessonSeed.order,
            isPublished: true,
          },
        },
        {
          upsert: true,
          returnDocument: "after",
          setDefaultsOnInsert: true,
          runValidators: true,
        },
      ).exec();

      if (!lesson) {
        throw new Error(
          `Unable to create or update lesson order ${lessonSeed.order} for '${courseSeed.slug}'`,
        );
      }

      console.log(`  Seeded lesson: ${lesson.titleEn}`);

      for (const vocabSeed of lessonSeed.vocabulary) {
        await VocabularyModel.updateOne(
          { course: course._id, lesson: lesson._id, order: vocabSeed.order },
          {
            $set: {
              course: course._id,
              lesson: lesson._id,
              ...vocabSeed,
            },
          },
          { upsert: true },
        ).exec();
      }

      await ReadingModel.updateOne(
        { course: course._id, lesson: lesson._id, order: 1 },
        {
          $set: {
            course: course._id,
            lesson: lesson._id,
            titleZh: lessonSeed.reading.titleZh,
            titleEn: lessonSeed.reading.titleEn,
            titlePinyin: lessonSeed.reading.titlePinyin,
            order: 1,
            content: lessonSeed.reading.content,
          },
        },
        { upsert: true },
      ).exec();

      await GrammarModel.updateOne(
        { course: course._id, lesson: lesson._id, order: 1 },
        {
          $set: {
            course: course._id,
            lesson: lesson._id,
            title: lessonSeed.grammar.title,
            structure: lessonSeed.grammar.structure,
            explanation: lessonSeed.grammar.explanation,
            examples: lessonSeed.grammar.examples,
            order: 1,
          },
        },
        { upsert: true },
      ).exec();

      if (lessonSeed.includeExerciseShowcase) {
        for (const exerciseSeed of buildExerciseShowcase()) {
          const exerciseType = String(exerciseSeed.type);
          const section = String(exerciseSeed.section);
          const order = Number(exerciseSeed.order);

          await ExerciseModel.updateOne(
            {
              course: course._id,
              lesson: lesson._id,
              type: exerciseType,
              section,
              order,
            },
            {
              $set: {
                course: course._id,
                lesson: lesson._id,
                ...exerciseSeed,
              },
            },
            { upsert: true },
          ).exec();
        }
      }
    }
  }

  const [
    courseCount,
    lessonCount,
    vocabularyCount,
    readingCount,
    grammarCount,
    exerciseCount,
  ] = await Promise.all([
    CourseModel.countDocuments().exec(),
    LessonModel.countDocuments().exec(),
    VocabularyModel.countDocuments().exec(),
    ReadingModel.countDocuments().exec(),
    GrammarModel.countDocuments().exec(),
    ExerciseModel.countDocuments().exec(),
  ]);

  console.log("Demo content seed complete");
  console.log(
    JSON.stringify(
      {
        courses: courseCount,
        lessons: lessonCount,
        vocabulary: vocabularyCount,
        readings: readingCount,
        grammar: grammarCount,
        exercises: exerciseCount,
      },
      null,
      2,
    ),
  );

  await mongoose.disconnect();
}

seed().catch(async (error) => {
  console.error("Seed demo content failed", error);
  await mongoose.disconnect();
  process.exit(1);
});
