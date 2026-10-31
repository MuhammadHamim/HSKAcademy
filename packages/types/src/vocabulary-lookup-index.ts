/**
 * Public, read-only lookup format consumed by the learner reader.
 * Bump this when the shape or meaning of entries changes.
 */
export const VOCABULARY_LOOKUP_SCHEMA_VERSION = 1;

export interface VocabularyLookupMatch {
  pinyin: string;
  meaning: string;
  level?: number;
}

export interface VocabularyLookupEntry {
  term: string;
  matches: VocabularyLookupMatch[];
}

export interface VocabularyLookupManifest {
  schemaVersion: number;
  contentVersion: string;
  chunkCount: number;
  entryCount: number;
  updatedAt: string;
}

export interface VocabularyLookupChunk {
  schemaVersion: number;
  contentVersion: string;
  chunkIndex: number;
  entries: VocabularyLookupEntry[];
}
