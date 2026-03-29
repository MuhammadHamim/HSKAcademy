import type { ExerciseType } from "@repo/types";
import { parseChooseRightAnswersAutoFill } from "./chooseRightAnswersAutoFill";
import { parseFillTheBlanksAutoFill } from "./fillTheBlanksAutoFill";
import { parseListenChoosePictureAutoFill } from "./listenChoosePictureAutoFill";
import { parseListenChooseOptionsAutoFill } from "./listenChooseOptionsAutoFill";
import { parseListenTrueFalsePictureAutoFill } from "./listenTrueFalsePictureAutoFill";
import { parseMatchSentencesAutoFill } from "./matchSentencesAutoFill";
import {
  parseListenTrueFalseSentenceAutoFill,
  parseReadTrueFalseSentenceAutoFill,
} from "./listenTrueFalseSentenceAutoFill";
import { parseReadChoosePictureAutoFill } from "./readChoosePictureAutoFill";
import { parseRearrangeWordsAutoFill } from "./rearrangeWordsAutoFill";
import type {
  ExerciseAutoFillParseOptions,
  ExerciseAutoFillParser,
  ExerciseAutoFillResult,
} from "./types";

const AUTO_FILL_PARSERS: Partial<Record<ExerciseType, ExerciseAutoFillParser>> =
  {
    "listen-choose-picture": parseListenChoosePictureAutoFill,
    "listen-choose-options": parseListenChooseOptionsAutoFill,
    "listen-decide-true-false-picture": parseListenTrueFalsePictureAutoFill,
    "listen-decide-true-false-sentence": parseListenTrueFalseSentenceAutoFill,
    "read-choose-picture": parseReadChoosePictureAutoFill,
    "read-decide-true-false-sentence": parseReadTrueFalseSentenceAutoFill,
    "choose-right-answers": parseChooseRightAnswersAutoFill,
    "fill-the-blanks": parseFillTheBlanksAutoFill,
    "match-sentences": parseMatchSentencesAutoFill,
    "rearrange-words": parseRearrangeWordsAutoFill,
  };

const AUTO_FILL_HINTS: Partial<Record<ExerciseType, string>> = {
  "listen-choose-picture":
    "Paste title, example, question blocks, and answer key. Chinese/English content supports single-line and multi-line text. The form auto-fills title, questions, and example. Audio and picture URLs stay manual.",
  "listen-choose-options":
    "Paste title, example/question blocks with Chinese+English dialogue, options A-C, and answer key. The form auto-fills title, passage fields, question prompts, options, answers, and example.",
  "read-choose-picture":
    "Paste title, example/question blocks with Chinese and English sentence lines plus answer key letters A-F. The form auto-fills title, questions, picture orders, and example.",
  "listen-decide-true-false-picture":
    "Paste title, example/question blocks with sentence fields and optional picture URLs, then answer key. Chinese/English content supports single-line and multi-line text. The form auto-fills questions and answer key mapping.",
  "listen-decide-true-false-sentence":
    "Paste title, example/question blocks with sentence + question fields, and answer key. Chinese/English content supports single-line and multi-line text. The form auto-fills sentence context, questions, answers, and example.",
  "read-decide-true-false-sentence":
    "Paste title, example/question blocks with sentence + question fields, and answer key. Chinese/English content supports single-line and multi-line text. The form auto-fills sentence context, questions, answers, and example.",
  "choose-right-answers":
    "Paste title, example/question blocks with passage + question (Chinese/English), options A-C, and answer key. The form auto-fills passage fields, question fields, options, answers, and example.",
  "fill-the-blanks":
    "Paste title, word bank A-F, one example block, question blocks with Chinese/English sentence lines, and answer key letters. The form auto-fills title, word bank options, question answers, and example.",
  "match-sentences":
    "Paste title, Response Options (A-F) with Chinese/English lines, one example sentence block with answer, question sentence blocks, and answer key letters. The form auto-fills options, questions, and example.",
  "rearrange-words":
    "Paste title lines, then Chinese sentence lines (numbered or plain) with Meaning lines. Auto-fill calls backend nodejieba tokenization to generate ordered words, sentence pinyin, and meaning fields.",
};

const AUTO_FILL_TEMPLATES: Partial<Record<ExerciseType, string>> = {
  "listen-choose-picture": `第1-5题：听对话，选择与对话内容一致的图片
Questions 1-5: Choose the right picture for each dialogue you hear.
Example:
Chinese:
男：...
女：...
English:
Man: ...
Woman: ...
Question 1:
Chinese:
男：...
女：...
English:
Man: ...
Woman: ...
Question 2:
Chinese:
男：...
女：...
English:
Man: ...
Woman: ...
Single-line format also works:
Example:
Chinese: ...
English: ...
Question 1:
Chinese: ...
English: ...
Answer Key:
Questions 1-5: F A E B C`,
  "listen-choose-options": `第11-15题：听短对话，选择正确答案
Questions 11-15: Listen to the short dialogues and choose the right answers.
Example:
Chinese:
男：...
女：...
问：...
English:
Man: ...
Woman: ...
Question: ...
Options:
A ... - ...
B ... - ...
C ... - ...
Answer: A
Question 11:
Chinese:
男：...
女：...
问：...
English:
Man: ...
Woman: ...
Question: ...
Options:
A ... - ...
B ... - ...
C ... - ...
Answer Key:
Questions 11-15: A C B B C

Note: The parser stores dialogue lines as passageZh/passageEn/passagePinyin and the 问:/Question line as zh/en/pinyin.`,
  "read-choose-picture": `第16-20 题:看图片,选择与句子内容一致的图片
Questions 16-20: Choose the right picture for each sentence.
Example:
Chinese: 每个星期六,我都去打篮球。
English: I go to play basketball every Saturday.
Answer: D
Question 16:
Chinese: 一月的北京天气最冷。
English: Beijing's weather is coldest in January.
Question 17:
Chinese: 爸爸现在不能回来,他在工作呢。
English: Dad can't come back now; he's working.
Answer Key:
Questions 16-20: E A C F B`,
  "listen-decide-true-false-picture": `第1-5题:听句子,判断对错
Questions 1-5: Decide whether the pictures are right or wrong based on the sentences you hear.
Example:
Sentence (Chinese):
...
Sentence (English):
...
Picture: https://example.com/pic-1.jpg
Sentence (Chinese):
...
Sentence (English):
...
Picture: https://example.com/pic-2.jpg
Question 1:
Sentence (Chinese):
...
Sentence (English):
...
Picture: https://example.com/q1.jpg
Question 2:
Sentence (Chinese):
...
Sentence (English):
...
Answer Key:
Questions 1-5: ✓ ✗ ✓ ✓ ✓`,
  "listen-decide-true-false-sentence": `第6-10题：听句子，判断对错
Questions 6-10: Decide whether the statements are true or false based on the sentences you hear.
Example 1:
Sentence (Chinese):
...
Sentence (English):
...
Question (Chinese):
...
Question (English):
...
Answer: ✓ True
Question 6:
Sentence (Chinese):
...
Sentence (English):
...
Question (Chinese):
...
Question (English):
...
Answer Key:
Questions 6-10: ✓ ✗ ✗ ✓ ✗`,
  "read-decide-true-false-sentence": `第26-30 题:判断下列句子的意思是否正确
Questions 26-30: Decide whether the inferences are true or false.
Example 1:
Sentence (Chinese):
现在是11点30分, 他们已经游了20分钟了。
Sentence (English):
It's 11:30 now. They have been swimming for 20 minutes.
Question (Chinese):
他们11点10分开始游泳。
Question (English):
They started swimming at 11:10.
Answer: ✓ True
Question 26:
Sentence (Chinese):
...
Sentence (English):
...
Question (Chinese):
...
Question (English):
...
Answer Key:
Questions 26-30: ✗ ✓ ✗ ✓ ✗`,
  "choose-right-answers": `第31-35题:选择正确答案
Questions 31-35: Choose the right answers.
Example:
Passage (Chinese):
...
Passage (English):
...
Question (Chinese):
★ ...
Question (English):
★ ...
Options:
A ... - ...
B ... - ...
C ... - ...
Answer: C
Question 31:
Passage (Chinese):
...
Passage (English):
...
Question (Chinese):
★ ...
Question (English):
★ ...
Options:
A ... - ...
B ... - ...
C ... - ...
Answer Key:
Questions 31-35: A B B C A`,
  "fill-the-blanks": `第26-30题:用合适的词语填空
Questions 26-30: Fill in the blanks with the correct words.
Word Bank:
A 难 - difficult
B 希望 - hope
C 一直 - all the time
D 一边 - while
E 声音 - sound
F 可怕 - scary
Example 1:
Sentence (Chinese):
可是，直到今天我也没听到它们发出的______。
Sentence (English):
However, up to today I still haven't heard the ______ they make.
Answer: E
Question 26:
Sentence (Chinese):
今天的汉语考试太______了。
Sentence (English):
Today's Chinese exam was too ______.
Question 27:
Sentence (Chinese):
你说的话很有道理，我______赞成你的想法。
Sentence (English):
What you said makes sense; I ______ agree with your idea.
Answer Key:
Questions 26-30: A C D B F`,
  "match-sentences": `第21-25题:选择合适的问答
Questions 21-25: Match the two parts of the same dialogue.
Response Options (A-F):
A ...
English: ...
B ...
English: ...
Example:
F ...
English: ...
Answer: E
Question 21:
Sentence (Chinese):
...
Sentence (English):
...
Question 22:
Sentence (Chinese):
...
Sentence (English):
...
Answer Key:
Questions 21-25: C D A F B`,
  "rearrange-words": `第36-40 题:连词成句
Questions 36-40: Rearrange the words/phrases to make sentences.
例如: 河上有一条小船。
example:

36. 下课了就去买书。
Meaning: After class is over, [we/I] will go buy books.
37. 快下楼去看看吧。
Meaning: Quickly go downstairs and take a look.
38. 我弟弟飞机上就睡觉。
Meaning: My younger brother sleeps as soon as he is on the plane.
39. 我写完了作业就出去玩儿。
Meaning: I will go out to play as soon as I finish my homework.
40. 请快进来教室。
Meaning: Please come into the classroom quickly.`,
};

export function supportsExerciseAutoFill(type: ExerciseType) {
  return Boolean(AUTO_FILL_PARSERS[type]);
}

export function getExerciseAutoFillHint(type: ExerciseType) {
  return (
    AUTO_FILL_HINTS[type] ??
    "Paste structured exercise text to auto-fill supported fields."
  );
}

export function getExerciseAutoFillTemplate(type: ExerciseType) {
  return AUTO_FILL_TEMPLATES[type] ?? "Paste structured exercise text here.";
}

export async function parseExerciseAutoFillText(
  type: ExerciseType,
  input: string,
  options?: ExerciseAutoFillParseOptions,
): Promise<ExerciseAutoFillResult> {
  const parser = AUTO_FILL_PARSERS[type];
  if (!parser) {
    throw new Error(`Auto-fill is not available for \"${type}\" yet.`);
  }

  return parser(input, options);
}
