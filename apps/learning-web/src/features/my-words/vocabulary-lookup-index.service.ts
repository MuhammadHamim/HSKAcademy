import type {
  VocabularyLookupEntry,
  VocabularyLookupManifest,
} from "@repo/types";
import {
  collection,
  doc,
  getDoc,
  getDocs,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";
import type { CourseVocabulary } from "./my-words.service";
import { VOCABULARY_LOOKUP_SCHEMA_VERSION } from "@repo/types";

const META_COLLECTION = "vocabularyLookupIndexMeta";
const GENERATION_COLLECTION = "vocabularyLookupIndexGenerations";
const LOCAL_CACHE_KEY = "hsk-academy:vocabulary-lookup-index:v1";
const VERSION_CHECK_INTERVAL_MS = 5 * 60 * 1000;

type CachedVocabularyIndex = {
  schemaVersion: number;
  contentVersion: string;
  entries: VocabularyLookupEntry[];
};

let cachedEntries: Map<string, VocabularyLookupEntry["matches"]> | null = null;
let currentVersion = "";
let lastCheckedAt = 0;
let refreshRequest: Promise<boolean> | null = null;

function normalizeTerm(value: string): string {
  return value.replace(/\s+/g, "").trim();
}

function indexEntries(
  entries: VocabularyLookupEntry[],
): Map<string, VocabularyLookupEntry["matches"]> {
  return new Map(
    entries.map((entry) => [normalizeTerm(entry.term), entry.matches]),
  );
}

function readLocalCache(): CachedVocabularyIndex | null {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("schemaVersion" in parsed) ||
      !("contentVersion" in parsed) ||
      !("entries" in parsed) ||
      !Array.isArray(parsed.entries)
    ) {
      return null;
    }
    const cached = parsed as CachedVocabularyIndex;
    if (
      !Number.isInteger(cached.schemaVersion) ||
      typeof cached.contentVersion !== "string" ||
      cached.entries.some(
        (entry) =>
          !entry ||
          typeof entry.term !== "string" ||
          !Array.isArray(entry.matches) ||
          entry.matches.some(
            (match) =>
              !match ||
              typeof match.pinyin !== "string" ||
              typeof match.meaning !== "string",
          ),
      )
    ) {
      return null;
    }
    return cached;
  } catch {
    return null;
  }
}

function useLocalCache(cache: CachedVocabularyIndex): void {
  if (cache.schemaVersion !== VOCABULARY_LOOKUP_SCHEMA_VERSION) return;
  cachedEntries = indexEntries(cache.entries);
  currentVersion = cache.contentVersion;
}

function installCache(cache: CachedVocabularyIndex): void {
  useLocalCache(cache);
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Keep the session in-memory if browser storage is full or unavailable.
  }
}

function validateManifest(value: unknown): VocabularyLookupManifest | null {
  if (!value || typeof value !== "object") return null;
  const manifest = value as Partial<VocabularyLookupManifest>;
  if (
    !Number.isInteger(manifest.schemaVersion) ||
    typeof manifest.contentVersion !== "string" ||
    !manifest.contentVersion ||
    !Number.isInteger(manifest.chunkCount) ||
    (manifest.chunkCount ?? 0) < 1 ||
    !Number.isInteger(manifest.entryCount) ||
    (manifest.entryCount ?? 0) < 1
  ) {
    return null;
  }
  return manifest as VocabularyLookupManifest;
}

async function refreshIndex(): Promise<boolean> {
  if (Date.now() - lastCheckedAt < VERSION_CHECK_INTERVAL_MS) {
    return Boolean(cachedEntries);
  }
  if (refreshRequest) return refreshRequest;

  refreshRequest = (async () => {
    const localCache = readLocalCache();
    if (localCache) useLocalCache(localCache);
    // Throttle failed version checks too, so an offline lookup does not retry
    // Firestore for every selected word.
    lastCheckedAt = Date.now();

    try {
      const manifestSnapshot = await getDoc(
        doc(firestoreDb, META_COLLECTION, "current"),
      );
      if (!manifestSnapshot.exists()) return Boolean(cachedEntries);

      const manifest = validateManifest(manifestSnapshot.data());
      if (!manifest) throw new Error("Vocabulary index version is invalid.");
      if (manifest.schemaVersion !== VOCABULARY_LOOKUP_SCHEMA_VERSION) {
        throw new Error(
          `Vocabulary index schema ${manifest.schemaVersion} is not supported by this app (expected ${VOCABULARY_LOOKUP_SCHEMA_VERSION}). Update the learner app, then refresh the index again.`,
        );
      }
      if (
        cachedEntries &&
        currentVersion === manifest.contentVersion &&
        localCache?.schemaVersion === manifest.schemaVersion
      ) {
        return true;
      }

      const chunksSnapshot = await getDocs(
        collection(
          firestoreDb,
          GENERATION_COLLECTION,
          manifest.contentVersion,
          "chunks",
        ),
      );
      if (chunksSnapshot.size !== manifest.chunkCount) {
        throw new Error("Vocabulary index is incomplete; retry the refresh.");
      }
      const entries = chunksSnapshot.docs
        .sort(
          (left, right) =>
            Number(left.data().chunkIndex ?? 0) -
            Number(right.data().chunkIndex ?? 0),
        )
        .flatMap((chunk) => {
          const data = chunk.data();
          if (
            data.schemaVersion !== manifest.schemaVersion ||
            data.contentVersion !== manifest.contentVersion ||
            !Array.isArray(data.entries)
          ) {
            throw new Error("Vocabulary index chunk format is invalid.");
          }
          const chunkEntries = data.entries as VocabularyLookupEntry[];
          if (
            chunkEntries.some(
              (entry) =>
                !entry ||
                typeof entry.term !== "string" ||
                !Array.isArray(entry.matches) ||
                entry.matches.some(
                  (match) =>
                    !match ||
                    typeof match.pinyin !== "string" ||
                    typeof match.meaning !== "string",
                ),
            )
          ) {
            throw new Error("Vocabulary index entries are invalid.");
          }
          return chunkEntries;
        });
      if (entries.length !== manifest.entryCount) {
        throw new Error("Vocabulary index term count does not match its version.");
      }

      installCache({
        schemaVersion: manifest.schemaVersion,
        contentVersion: manifest.contentVersion,
        entries,
      });
      return true;
    } catch (error) {
      if (!cachedEntries && localCache) useLocalCache(localCache);
      if (error instanceof Error) {
        console.warn("Vocabulary lookup index could not be refreshed.", error);
        if (error.message.includes("is not supported by this app")) {
          return false;
        }
      }
      return Boolean(cachedEntries);
    }
  })().finally(() => {
    refreshRequest = null;
  });
  return refreshRequest;
}

export function checkVocabularyLookupIndexVersion(): Promise<boolean> {
  return refreshIndex();
}

export async function lookupVocabularyInIndex(
  rawTerms: string[],
): Promise<CourseVocabulary | null | undefined> {
  if (!(await refreshIndex())) return undefined;
  if (!cachedEntries) return undefined;
  const index = cachedEntries;

  const terms = [...new Set(rawTerms.map(normalizeTerm).filter(Boolean))];
  const exactTerm = terms[0] && index.has(terms[0]) ? terms[0] : "";
  const matchedTerm =
    exactTerm ||
    terms
      .filter((term) => index.has(term))
      .sort(
        (left, right) =>
          Math.abs(left.length - (terms[0]?.length ?? 0)) -
          Math.abs(right.length - (terms[0]?.length ?? 0)),
      )[0] ||
    "";
  const matches = matchedTerm ? index.get(matchedTerm) : undefined;
  if (!matches?.length) return null;

  const uniqueMatches = [
    ...new Map(
      matches
        .filter((entry) => entry.meaning.trim())
        .map((entry) => [
          `${entry.pinyin}\u0000${entry.meaning}`,
          { word: matchedTerm, pinyin: entry.pinyin, meaning: entry.meaning },
        ]),
    ).values(),
  ];
  if (!uniqueMatches.length) return null;
  return {
    pinyin: uniqueMatches[0]?.pinyin ?? "",
    meaning: [...new Set(uniqueMatches.map((entry) => entry.meaning))].join("; "),
    levels: [],
    matches: uniqueMatches,
  };
}
