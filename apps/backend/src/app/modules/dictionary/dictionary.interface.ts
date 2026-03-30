import { Document } from "mongoose";

export type DictionarySearchTokens = {
  exact: string[];
  toneAgnostic: string[];
  initials: string[];
  partial: string[];
  english: string[];
};

export interface IDictionaryEntry {
  traditional: string;
  simplified: string;
  pinyinNumbered: string;
  pinyinToneAgnostic: string;
  englishDefinitions: string[];
  englishNormalized: string[];
  hskLevel?: number | null;
  searchTokens: DictionarySearchTokens;
}

export interface IDictionaryDocument extends Document, IDictionaryEntry {
  createdAt: Date;
  updatedAt: Date;
}

export type DictionaryMatchType =
  | "exact-hanzi"
  | "exact-pinyin"
  | "tone-agnostic"
  | "pinyin-initials"
  | "partial-pinyin"
  | "english-exact"
  | "english-prefix"
  | "fuzzy";

export interface IDictionarySearchParams {
  query: string;
  limit: number;
  hskLevel?: number;
}

export interface IDictionarySearchItem {
  id: string;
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
  source: "database" | "redis-cache" | "memory-cache";
  durationMs: number;
  totalCandidates: number;
  totalIndexedEntries: number;
  items: IDictionarySearchItem[];
}

export interface IDictionaryReindexResult {
  totalRows: number;
  processedRows: number;
  insertedRows: number;
  skippedDuplicateRows: number;
  hskMappedRows: number;
  totalIndexedEntries: number;
  durationMs: number;
}
