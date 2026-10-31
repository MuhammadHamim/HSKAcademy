import { pinyin } from "pinyin-pro";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  onSnapshot,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";
import { lookupVocabularyInIndex } from "./vocabulary-lookup-index.service";

export type MyWord = {
  id: string;
  chinese: string;
  pinyin: string;
  meaning: string;
  createdAt: string;
  updatedAt: string;
};

const LOCAL_WORDS_KEY = "hsk-academy:my-words:v1";
const CHINESE_PATTERN = /[\u3400-\u9fff]/;

function normalizeChinese(value: string): string {
  return value.replace(/\s+/g, "").trim();
}

function wordId(chinese: string): string {
  return encodeURIComponent(normalizeChinese(chinese));
}

export function generateWordPinyin(chinese: string): string {
  return pinyin(chinese, { toneType: "symbol" }).trim().toLowerCase();
}

function readLocalWords(): MyWord[] {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(LOCAL_WORDS_KEY) ?? "[]",
    );
    return Array.isArray(value)
      ? value.filter((entry): entry is MyWord =>
          Boolean(entry && typeof entry === "object" && "chinese" in entry),
        )
      : [];
  } catch {
    return [];
  }
}

function writeLocalWords(words: MyWord[]): void {
  localStorage.setItem(LOCAL_WORDS_KEY, JSON.stringify(words));
  window.dispatchEvent(new CustomEvent("my-words-changed"));
}

export function subscribeToMyWords(
  userId: string | null,
  onChange: (words: MyWord[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  if (!userId) {
    const update = () => onChange(readLocalWords());
    update();
    window.addEventListener("my-words-changed", update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener("my-words-changed", update);
      window.removeEventListener("storage", update);
    };
  }

  return onSnapshot(
    collection(firestoreDb, "users", userId, "myWords"),
    (snapshot) => {
      onChange(
        snapshot.docs
          .map((entry) => ({
            id: entry.id,
            chinese: String(entry.data().chinese ?? ""),
            pinyin: String(entry.data().pinyin ?? ""),
            meaning: String(entry.data().meaning ?? ""),
            createdAt: String(entry.data().createdAt ?? ""),
            updatedAt: String(entry.data().updatedAt ?? ""),
          }))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      );
    },
    (error) => onError?.(error),
  );
}

export type CourseVocabulary = {
  pinyin: string;
  meaning: string;
  levels: number[];
  matches: Array<{ word: string; pinyin: string; meaning: string }>;
};

const courseVocabularyCache = new Map<string, CourseVocabulary>();
const courseVocabularyRequests = new Map<
  string,
  Promise<CourseVocabulary | null>
>();
const courseLevelCache = new Map<string, number | null>();

async function getCourseLevel(courseId: string): Promise<number | null> {
  if (courseLevelCache.has(courseId))
    return courseLevelCache.get(courseId) ?? null;
  try {
    const course = (await getDoc(doc(firestoreDb, "courses", courseId))).data();
    const level = Number(course?.level ?? course?.hskLevel);
    const normalized = Number.isInteger(level) && level > 0 ? level : null;
    courseLevelCache.set(courseId, normalized);
    return normalized;
  } catch {
    return null;
  }
}

async function mapVocabularyMatches(
  matches: Array<{ data: () => Record<string, unknown> }>,
  includeCourseLevels = true,
): Promise<CourseVocabulary | null> {
  // Keep the snapshot receiver: Firestore's data() method reads internal
  // snapshot state from `this` and throws `_document` when detached.
  const entries = matches.map((snapshot) => snapshot.data());
  if (!entries.length) return null;
  const courseIds = includeCourseLevels ? [
    ...new Set(
      entries.map((entry) => String(entry.course ?? "")).filter(Boolean),
    ),
  ] : [];
  const courseLevels = includeCourseLevels
    ? await Promise.all(courseIds.map(getCourseLevel))
    : [];
  const levels = new Set<number>();
  for (const entry of entries) {
    const directLevel = Number(entry.hskLevel ?? entry.level);
    if (Number.isInteger(directLevel) && directLevel > 0) {
      levels.add(directLevel);
      continue;
    }
    const courseIndex = courseIds.indexOf(String(entry.course ?? ""));
    const level = courseLevels[courseIndex];
    if (level != null) levels.add(level);
  }
  return {
    pinyin: String(entries.find((entry) => entry.pinyin)?.pinyin ?? ""),
    meaning: [
      ...new Set(
        entries
          .map((entry) => String(entry.titleEn ?? "").trim())
          .filter(Boolean),
      ),
    ].join("; "),
    levels: [...levels].sort((a, b) => a - b),
    matches: entries.map((entry) => ({
      word: String(entry.titleZh ?? ""),
      pinyin: String(entry.pinyin ?? ""),
      meaning: String(entry.titleEn ?? "").trim(),
    })),
  };
}

function selectVocabularyMatches(
  matches: Array<{ data: () => Record<string, unknown> }>,
  normalized: string,
  candidates: string[],
) {
  const exactMatches = matches.filter(
    (entry) => normalizeChinese(String(entry.data().titleZh ?? "")) === normalized,
  );
  if (exactMatches.length) return exactMatches;

  return matches
    .slice()
    .sort((left, right) => {
      const leftLength = String(left.data().titleZh ?? "").length;
      const rightLength = String(right.data().titleZh ?? "").length;
      const lengthDifference =
        Math.abs(leftLength - normalized.length) -
        Math.abs(rightLength - normalized.length);
      if (lengthDifference) return lengthDifference;
      const leftRank = candidates.indexOf(
        normalizeChinese(String(left.data().titleZh ?? "")),
      );
      const rightRank = candidates.indexOf(
        normalizeChinese(String(right.data().titleZh ?? "")),
      );
      return leftRank - rightRank;
    })
    .slice(0, 5);
}

export async function lookupCourseVocabulary(
  chinese: string,
  candidateWords: string[] = [],
): Promise<CourseVocabulary | null> {
  const normalized = normalizeChinese(chinese);
  const cachedValue = courseVocabularyCache.get(normalized);
  if (cachedValue) return cachedValue;
  const pending = courseVocabularyRequests.get(normalized);
  if (pending) return pending;

  const request = (async (): Promise<CourseVocabulary | null> => {
    const candidates = [
      ...new Set(
        [normalized, ...candidateWords].map(normalizeChinese).filter(Boolean),
      ),
    ].slice(0, 30);

    const indexedResult = await lookupVocabularyInIndex(candidates);
    if (indexedResult) return indexedResult;

    const vocabularyQuery = query(
      collection(firestoreDb, "vocabularies"),
      candidates.length > 1
        ? where("titleZh", "in", candidates)
        : where("titleZh", "==", normalized),
    );

    try {
      const cachedSnapshot = await getDocsFromCache(vocabularyQuery);
      if (cachedSnapshot.docs.length) {
        const selected = selectVocabularyMatches(
          cachedSnapshot.docs,
          normalized,
          candidates,
        );
        const cachedResult = await mapVocabularyMatches(selected, false);
        if (cachedResult) {
          courseVocabularyCache.set(normalized, cachedResult);
          return cachedResult;
        }
      }
    } catch {
      // Cache misses are expected when the vocabulary collection was not opened before.
    }

    // A current index gives a complete, cached answer set. Avoid a Firestore
    // request for every word when it confirms that a term is not in the index.
    if (indexedResult !== undefined) return null;

    try {
      const snapshot = await getDocs(vocabularyQuery);
      if (snapshot.docs.length > 0) {
        const selectedMatches = selectVocabularyMatches(
          snapshot.docs,
          normalized,
          candidates,
        );
        const result = await mapVocabularyMatches(selectedMatches);
        if (!result) return null;
        if (
          selectedMatches.some(
            (entry) =>
              normalizeChinese(String(entry.data().titleZh ?? "")) === normalized,
          )
        ) {
          courseVocabularyCache.set(normalized, result);
        }
        return result;
      }
      return null;
    } catch (error) {
      throw error;
    }
  })().finally(() => courseVocabularyRequests.delete(normalized));
  courseVocabularyRequests.set(normalized, request);
  return request;
}

export async function addMyWord(
  userId: string | null,
  rawChinese: string,
): Promise<boolean> {
  const chinese = normalizeChinese(rawChinese);
  if (!chinese || !CHINESE_PATTERN.test(chinese)) return false;
  const id = wordId(chinese);
  const vocabulary = await lookupCourseVocabulary(chinese);
  const now = new Date().toISOString();

  if (!userId) {
    const words = readLocalWords();
    if (words.some((word) => normalizeChinese(word.chinese) === chinese))
      return false;
    writeLocalWords([
      {
        id,
        chinese,
        pinyin: vocabulary?.pinyin || generateWordPinyin(chinese),
        meaning: vocabulary?.meaning ?? "",
        createdAt: now,
        updatedAt: now,
      },
      ...words,
    ]);
    return true;
  }

  const wordRef = doc(firestoreDb, "users", userId, "myWords", id);
  try {
    if ((await getDoc(wordRef)).exists()) return false;
  } catch {
    try {
      if ((await getDocFromCache(wordRef)).exists()) return false;
    } catch {
      // Offline cache misses are expected for new words.
    }
  }
  await setDoc(
    wordRef,
    {
      chinese,
      pinyin: vocabulary?.pinyin || generateWordPinyin(chinese),
      meaning: vocabulary?.meaning ?? "",
      createdAt: now,
      updatedAt: now,
    },
    { merge: true },
  );
  return true;
}

export async function updateMyWord(
  userId: string | null,
  word: MyWord,
  changes: Pick<MyWord, "chinese" | "meaning">,
): Promise<void> {
  const chinese = normalizeChinese(changes.chinese);
  if (!chinese || !CHINESE_PATTERN.test(chinese))
    throw new Error("Enter Chinese characters for the word.");
  const now = new Date().toISOString();
  const vocabulary = await lookupCourseVocabulary(chinese);
  const updated = {
    ...word,
    id: wordId(chinese),
    chinese,
    pinyin: vocabulary?.pinyin || generateWordPinyin(chinese),
    meaning: changes.meaning.trim() || vocabulary?.meaning || "",
    updatedAt: now,
  };

  if (!userId) {
    const words = readLocalWords();
    const duplicate = words.some(
      (entry) =>
        entry.id !== word.id && normalizeChinese(entry.chinese) === chinese,
    );
    if (duplicate) throw new Error("That word is already in My Words.");
    writeLocalWords(
      words.map((entry) => (entry.id === word.id ? updated : entry)),
    );
    return;
  }

  if (updated.id !== word.id) {
    const nextRef = doc(firestoreDb, "users", userId, "myWords", updated.id);
    try {
      if ((await getDoc(nextRef)).exists())
        throw new Error("That word is already in My Words.");
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "That word is already in My Words."
      )
        throw error;
      try {
        if ((await getDocFromCache(nextRef)).exists())
          throw new Error("That word is already in My Words.");
      } catch (cacheError) {
        if (
          cacheError instanceof Error &&
          cacheError.message === "That word is already in My Words."
        )
          throw cacheError;
      }
    }
    await deleteDoc(doc(firestoreDb, "users", userId, "myWords", word.id));
  }
  await setDoc(
    doc(firestoreDb, "users", userId, "myWords", updated.id),
    updated,
  );
}

export async function deleteMyWord(
  userId: string | null,
  word: MyWord,
): Promise<void> {
  if (!userId) {
    writeLocalWords(readLocalWords().filter((entry) => entry.id !== word.id));
    return;
  }
  await deleteDoc(doc(firestoreDb, "users", userId, "myWords", word.id));
}
