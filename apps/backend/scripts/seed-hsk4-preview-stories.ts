import { pinyin } from "pinyin-pro";
import { segmentChineseWords } from "@repo/utils/chinese/segmentChineseWords";
import { getFirebaseAdminFirestore } from "../src/lib/firebase/firebase-admin.js";

type DemoSentence = { hanzi: string; translation: string };
type DemoChapter = {
  titleEn: string;
  titleZh: string;
  sentences: DemoSentence[];
};
type DemoStory = {
  slug: string;
  titleEn: string;
  titleZh: string;
  genre: "slice-of-life" | "adventure" | "mystery";
  description: string;
  descriptionZh: string;
  tags: string[];
  isFeatured: boolean;
  chapters: DemoChapter[];
};

const PROJECT_ID = "hsk-academy-2c942";
const stories: DemoStory[] = [
  {
    slug: "the-late-bus",
    titleEn: "The Late Bus",
    titleZh: "迟到的公交车",
    genre: "slice-of-life",
    description:
      "A rainy evening, a missed bus, and a small act of kindness bring two neighbors together.",
    descriptionZh:
      "一个下雨的晚上，因为一辆错过的公交车，两个邻居有了温暖的相遇。",
    tags: ["daily life", "neighbors", "kindness"],
    isFeatured: true,
    chapters: [
      {
        titleEn: "A Rainy Evening",
        titleZh: "下雨的晚上",
        sentences: [
          {
            hanzi: "星期五下班以后，林涛发现外面下起了大雨。",
            translation:
              "After work on Friday, Lin Tao noticed that it had started raining heavily outside.",
          },
          {
            hanzi: "他没有带雨伞，只好站在车站等雨小一点。",
            translation:
              "He had not brought an umbrella, so he had to wait at the bus stop for the rain to ease.",
          },
          {
            hanzi: "他看了看手机，发现最后一班公交车已经开走了。",
            translation:
              "He checked his phone and saw that the last bus had already left.",
          },
          {
            hanzi: "林涛有点儿着急，因为他还要回家给女儿做饭。",
            translation:
              "Lin Tao was a little worried because he still had to go home and cook for his daughter.",
          },
          {
            hanzi: "这时，一个拿着蓝色雨伞的女人走到他身边。",
            translation:
              "Just then, a woman carrying a blue umbrella came over to him.",
          },
        ],
      },
      {
        titleEn: "A Ride Home",
        titleZh: "回家的路",
        sentences: [
          {
            hanzi: "女人认出了林涛，原来她住在他家隔壁。",
            translation:
              "The woman recognized Lin Tao; it turned out that she lived next door to him.",
          },
          {
            hanzi: "她说自己开了车，可以顺路送他回家。",
            translation:
              "She said she had driven there and could drop him off on her way home.",
          },
          {
            hanzi: "林涛本来想拒绝，但是雨越下越大，他最后还是同意了。",
            translation:
              "Lin Tao had meant to refuse, but the rain kept getting heavier, so he finally agreed.",
          },
          {
            hanzi: "路上，他们发现两个人都喜欢做饭，也都常常加班。",
            translation:
              "On the way, they discovered that they both liked cooking and often worked late.",
          },
          {
            hanzi: "到家以后，林涛邀请她周末来家里吃饭。",
            translation:
              "When they arrived, Lin Tao invited her to have dinner at his home that weekend.",
          },
          {
            hanzi: "他没想到，错过一班车竟然让他认识了新朋友。",
            translation:
              "He had not expected that missing a bus would help him meet a new friend.",
          },
        ],
      },
    ],
  },
  {
    slug: "the-neighbors-garden",
    titleEn: "The Neighbor’s Garden",
    titleZh: "邻居的花园",
    genre: "slice-of-life",
    description:
      "A new apartment resident learns about patience and community from an older neighbor who grows flowers.",
    descriptionZh:
      "一位新住户从爱种花的邻居那里，学会了耐心，也认识了社区里的朋友。",
    tags: ["community", "plants", "friendship"],
    isFeatured: true,
    chapters: [
      {
        titleEn: "The Empty Corner",
        titleZh: "空着的角落",
        sentences: [
          {
            hanzi: "王敏刚搬进新小区，就注意到楼下有一块空地。",
            translation:
              "Soon after Wang Min moved into the new neighborhood, she noticed an empty patch of land downstairs.",
          },
          {
            hanzi: "每天早上，一位老人都会在那里给几盆花浇水。",
            translation:
              "Every morning, an older man watered several pots of flowers there.",
          },
          {
            hanzi: "王敏很喜欢花，便问老人能不能一起种一些新的。",
            translation:
              "Wang Min loved flowers, so she asked whether they could plant some new ones together.",
          },
          {
            hanzi: "老人笑着说，种花不难，重要的是每天照顾它们。",
            translation:
              "The man smiled and said that growing flowers was not difficult; the important thing was caring for them every day.",
          },
          {
            hanzi: "他们决定先种容易照顾的太阳花和小草。",
            translation:
              "They decided to start with easy-to-care-for sunflowers and small plants.",
          },
        ],
      },
      {
        titleEn: "A Garden for Everyone",
        titleZh: "大家的花园",
        sentences: [
          {
            hanzi: "过了几个星期，空地上出现了许多绿色的叶子。",
            translation:
              "After a few weeks, many green leaves appeared in the empty patch.",
          },
          {
            hanzi: "楼里的孩子常常下来帮忙，还给花园做了一个小牌子。",
            translation:
              "The children in the building often came down to help and even made a small sign for the garden.",
          },
          {
            hanzi: "牌子上写着：请大家一起保护这里的花。",
            translation:
              "The sign said, “Please help protect the flowers here.”",
          },
          {
            hanzi: "老人告诉王敏，他以前觉得自己一个人住得很安静。",
            translation:
              "The man told Wang Min that he used to think living alone was peaceful.",
          },
          {
            hanzi: "现在，他每天都能和邻居说话，生活也变得更有意思了。",
            translation:
              "Now he could talk with his neighbors every day, and life had become more interesting.",
          },
          {
            hanzi: "王敏看着新开的花，觉得这块小花园已经属于大家了。",
            translation:
              "Looking at the newly opened flowers, Wang Min felt that the little garden now belonged to everyone.",
          },
        ],
      },
    ],
  },
  {
    slug: "a-small-mistake-at-the-museum",
    titleEn: "A Small Mistake at the Museum",
    titleZh: "博物馆里的小误会",
    genre: "mystery",
    description:
      "A student volunteer, a missing notebook, and one confusing message turn a quiet museum visit into a friendly mystery.",
    descriptionZh:
      "一本找不到的笔记本和一条容易误解的信息，让一次安静的博物馆参观变成了有趣的小谜题。",
    tags: ["museum", "school", "mystery"],
    isFeatured: false,
    chapters: [
      {
        titleEn: "The Missing Notebook",
        titleZh: "不见了的笔记本",
        sentences: [
          {
            hanzi: "周六上午，陈可在博物馆做志愿者。",
            translation:
              "On Saturday morning, Chen Ke was volunteering at the museum.",
          },
          {
            hanzi: "她刚给一群学生介绍完一幅古画，就发现自己的笔记本不见了。",
            translation:
              "After showing a group of students an old painting, she noticed that her notebook was missing.",
          },
          {
            hanzi: "里面有她准备好的介绍和下午的工作安排。",
            translation:
              "It contained the introduction she had prepared and her schedule for the afternoon.",
          },
          {
            hanzi: "她问了几位同学，但是大家都说没有看见。",
            translation:
              "She asked several students, but none of them had seen it.",
          },
          {
            hanzi: "同事提醒她，最后一次看见笔记本是在二楼的休息区。",
            translation:
              "A coworker reminded her that the last time she saw the notebook was in the second-floor lounge.",
          },
        ],
      },
      {
        titleEn: "The Message on the Table",
        titleZh: "桌上的字条",
        sentences: [
          {
            hanzi: "陈可回到休息区，发现桌上放着一张字条。",
            translation:
              "Chen Ke returned to the lounge and found a note on the table.",
          },
          {
            hanzi: "上面写着：我把本子放到服务台了，请别着急。",
            translation:
              "It said, “I took the notebook to the information desk. Please don’t worry.”",
          },
          {
            hanzi: "她马上去服务台，却发现那里的工作人员还没有收到本子。",
            translation:
              "She hurried to the information desk, but the staff there had not received it.",
          },
          {
            hanzi: "这时，一个小男孩跑过来，说他把本子交给了入口的同事。",
            translation:
              "Just then, a young boy ran over and said that he had given the notebook to a coworker at the entrance.",
          },
          {
            hanzi: "原来，大家说的服务台不是同一个地方。",
            translation:
              "It turned out that everyone meant a different information desk.",
          },
          {
            hanzi:
              "找到笔记本以后，陈可向大家道谢，还邀请小男孩参加下一次活动。",
            translation:
              "After finding the notebook, Chen Ke thanked everyone and invited the boy to join the next activity.",
          },
        ],
      },
    ],
  },
];

function slugify(value: string): string {
  return value
    .toLocaleLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function makeTokens(sentences: DemoSentence[]) {
  const tokens: Array<Record<string, unknown>> = [];
  sentences.forEach((sentence, sentenceIndex) => {
    if (sentenceIndex > 0) {
      tokens.push({
        index: tokens.length,
        hanzi: "",
        pinyin: "",
        pinyinNumbered: "",
        tones: [],
        hskLevel: null,
        isWord: false,
        isParagraphBreak: true,
      });
    }

    for (const part of segmentChineseWords(sentence.hanzi)) {
      const numbered = part.isWord
        ? pinyin(part.text, { toneType: "num" })
        : "";
      tokens.push({
        index: tokens.length,
        hanzi: part.text,
        pinyin: part.isWord ? pinyin(part.text) : "",
        pinyinNumbered: numbered,
        tones: [...numbered.matchAll(/[1-5]/g)].map((match) =>
          Number(match[0]),
        ),
        hskLevel: null,
        isWord: part.isWord,
        sentenceMeaningEn: sentence.translation,
      });
    }
  });
  return tokens;
}

async function seed(): Promise<void> {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("Refusing to seed while FIRESTORE_EMULATOR_HOST is set.");
  }
  if (process.env.FIREBASE_PROJECT_ID !== PROJECT_ID) {
    throw new Error(
      `Refusing to seed unexpected Firebase project: ${process.env.FIREBASE_PROJECT_ID ?? "<unset>"}`,
    );
  }

  const db = getFirebaseAdminFirestore();
  const now = new Date().toISOString();
  const batch = db.batch();
  const dryRun = process.argv.includes("--dry-run");
  const retokenize = process.argv.includes("--retokenize");
  const summary: Array<{ storyId: string; slug: string; chapters: number }> =
    [];

  for (const story of stories) {
    const storyId = `demo-hsk4-${story.slug}`;
    const storyRef = db.collection("stories").doc(storyId);
    const storySnapshot = await storyRef.get();
    if (retokenize && !storySnapshot.exists) {
      throw new Error(`Cannot retokenize missing story document '${storyId}'.`);
    }
    if (storySnapshot.exists && !retokenize) {
      throw new Error(
        `Refusing to overwrite existing story document '${storyId}'.`,
      );
    }

    const storyData = {
      slug: story.slug,
      titleEn: story.titleEn,
      titleZh: story.titleZh,
      titlePinyin: pinyin(story.titleZh),
      hskLevel: 4,
      genre: story.genre,
      description: story.description,
      descriptionZh: story.descriptionZh,
      totalChapters: story.chapters.length,
      publishStatus: "published",
      tags: story.tags,
      isFeatured: story.isFeatured,
      createdAt: now,
      updatedAt: now,
    };
    if (!retokenize) batch.create(storyRef, storyData);

    story.chapters.forEach((chapter, chapterIndex) => {
      const chapterNumber = chapterIndex + 1;
      const chapterId = `chapter-${String(chapterNumber).padStart(2, "0")}`;
      const rawText = chapter.sentences.map((line) => line.hanzi).join("\n\n");
      const tokens = makeTokens(chapter.sentences);
      const chapterRef = storyRef.collection("chapters").doc(chapterId);
      const chapterData = {
        story: storyId,
        chapterNumber,
        titleEn: chapter.titleEn,
        titleZh: chapter.titleZh,
        titlePinyin: pinyin(chapter.titleZh),
        slug: `chapter-${chapterNumber}-${slugify(chapter.titleEn)}`,
        rawText,
        sentences: chapter.sentences,
        tokens,
        tokensProcessedAt: now,
        wordCount: tokens.filter((token) => token.isWord).length,
        readingTimeMinutes: Math.max(1, Math.ceil(rawText.length / 300)),
        publishStatus: "published",
        createdAt: now,
        updatedAt: now,
      };
      if (retokenize) {
        batch.update(chapterRef, {
          tokens,
          tokensProcessedAt: now,
          wordCount: tokens.filter((token) => token.isWord).length,
          updatedAt: now,
        });
      } else {
        batch.create(chapterRef, chapterData);
      }
    });

    summary.push({
      storyId,
      slug: story.slug,
      chapters: story.chapters.length,
    });
  }

  if (!dryRun) {
    await batch.commit();
  }
  console.log(
    JSON.stringify(
      {
        project: PROJECT_ID,
        mode: dryRun ? "dry-run" : retokenize ? "retokenized" : "created",
        stories: summary,
      },
      null,
      2,
    ),
  );
}

seed().catch((error: unknown) => {
  console.error("HSK 4 Firestore story seed failed:", error);
  process.exitCode = 1;
});
