import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type ServiceAccount,
} from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");
const workspaceRoot = path.resolve(__dirname, "..", "..", "..");

dotenv.config({ path: path.resolve(backendRoot, ".env") });

type CliOptions = {
  execute: boolean;
  verbose: boolean;
  limit?: number;
  projectId?: string;
  serviceAccountPath?: string;
};

function printUsage() {
  console.log(`
Migrate Firestore rearrange-sentences exercises to letter labels and sequence answers.

Usage:
  npm -w @repo/backend run firestore:migrate:rearrange-sentences-sequence -- [options]

Options:
  --execute                   Apply writes. Default is dry-run.
  --limit <number>            Limit number of processed docs.
  --project-id <id>           Firebase project id override.
  --service-account <path>    Service account JSON path override.
  --verbose                   Print unchanged docs too.
  --help                      Show help.
`);
}

function requireValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }

  return value;
}

function toPositiveInteger(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }

  return Math.trunc(parsed);
}

function parseCliOptions(argv: string[]): CliOptions {
  const options: CliOptions = {
    execute: false,
    verbose: false,
    projectId: process.env.FIREBASE_PROJECT_ID,
    serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
  };

  let index = 0;
  while (index < argv.length) {
    const arg = argv[index];

    switch (arg) {
      case "--execute":
        options.execute = true;
        index += 1;
        break;
      case "--verbose":
        options.verbose = true;
        index += 1;
        break;
      case "--limit":
        options.limit = toPositiveInteger(requireValue(argv, index, arg));
        index += 2;
        break;
      case "--project-id":
        options.projectId = requireValue(argv, index, arg).trim();
        index += 2;
        break;
      case "--service-account":
        options.serviceAccountPath = requireValue(argv, index, arg).trim();
        index += 2;
        break;
      case "--help":
        printUsage();
        process.exit(0);
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function resolveServiceAccountPath(
  inputPath: string | undefined,
): string | null {
  const candidate = (inputPath ?? "").trim();
  if (!candidate) {
    return null;
  }

  if (path.isAbsolute(candidate) && fs.existsSync(candidate)) {
    return candidate;
  }

  const fromWorkspace = path.resolve(workspaceRoot, candidate);
  if (fs.existsSync(fromWorkspace)) {
    return fromWorkspace;
  }

  const fromBackend = path.resolve(backendRoot, candidate);
  if (fs.existsSync(fromBackend)) {
    return fromBackend;
  }

  return null;
}

function ensureFirestore(options: CliOptions) {
  if (getApps().length > 0) {
    return getFirestore(getApps()[0]);
  }

  const resolvedServiceAccountPath = resolveServiceAccountPath(
    options.serviceAccountPath,
  );

  if (resolvedServiceAccountPath) {
    const serviceAccountRaw = fs.readFileSync(
      resolvedServiceAccountPath,
      "utf8",
    );
    const serviceAccount = JSON.parse(serviceAccountRaw) as ServiceAccount;

    const app = initializeApp({
      ...(options.projectId ? { projectId: options.projectId } : {}),
      credential: cert(serviceAccount),
    });

    return getFirestore(app);
  }

  const app = initializeApp({
    ...(options.projectId ? { projectId: options.projectId } : {}),
    credential: applicationDefault(),
  });

  return getFirestore(app);
}

function toRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function toOrderLetters(value: number): string {
  let normalized = Math.max(1, Math.trunc(value));
  let result = "";

  while (normalized > 0) {
    const offset = (normalized - 1) % 26;
    result = String.fromCharCode(65 + offset) + result;
    normalized = Math.floor((normalized - 1) / 26);
  }

  return result;
}

function toPositiveOrderLike(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const normalized = Math.trunc(value);
    return normalized >= 1 ? normalized : null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toUpperCase();
  if (!normalized) {
    return null;
  }

  const parsedNumeric = Number(normalized);
  if (Number.isFinite(parsedNumeric)) {
    const resolved = Math.trunc(parsedNumeric);
    return resolved >= 1 ? resolved : null;
  }

  if (/^[A-Z]+$/.test(normalized)) {
    let resolved = 0;
    for (const char of normalized) {
      resolved = resolved * 26 + (char.charCodeAt(0) - 64);
    }
    return resolved >= 1 ? resolved : null;
  }

  return null;
}

function toOrderLabel(value: unknown, fallbackOrder: number): string {
  if (typeof value === "string") {
    const normalized = value.trim().toUpperCase();
    if (/^[A-Z]+$/.test(normalized)) {
      return normalized;
    }
  }

  const numeric = toPositiveOrderLike(value) ?? fallbackOrder;
  return toOrderLetters(numeric);
}

function parseOrderTokens(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((entry, index) => toOrderLabel(entry, index + 1))
      .filter((entry) => entry.length > 0);
  }

  if (typeof value !== "string") {
    return [];
  }

  const normalized = value.trim().toUpperCase();
  if (!normalized) {
    return [];
  }

  if (/^[A-Z]+$/.test(normalized)) {
    return Array.from(normalized);
  }

  return normalized
    .split(/[\s,\/\-|>]+/)
    .map((entry, index) => toOrderLabel(entry, index + 1))
    .filter((entry) => entry.length > 0);
}

function resolveAnswerOrder(
  entry: Record<string, unknown>,
  validOrders: string[],
) {
  const fromSequence = parseOrderTokens(entry.answerSequence);
  const fromOrder = parseOrderTokens(entry.answerOrder);
  const candidate = fromSequence.length > 0 ? fromSequence : fromOrder;

  if (candidate.length !== validOrders.length) {
    return validOrders;
  }

  const seen = new Set<string>();
  const isValid = candidate.every((token) => {
    if (!validOrders.includes(token)) {
      return false;
    }

    if (seen.has(token)) {
      return false;
    }

    seen.add(token);
    return true;
  });

  return isValid ? candidate : validOrders;
}

function sortOrderLabels(labels: string[]) {
  return labels.slice().sort((left, right) => {
    const leftRank = toPositiveOrderLike(left) ?? Number.MAX_SAFE_INTEGER;
    const rightRank = toPositiveOrderLike(right) ?? Number.MAX_SAFE_INTEGER;
    return leftRank - rightRank;
  });
}

function normalizeEntry(value: unknown): {
  changed: boolean;
  value: Record<string, unknown>;
} {
  const entry = toRecord(value);
  if (Object.keys(entry).length === 0) {
    return { changed: false, value: entry };
  }

  const sourceSentences = toArray(entry.sentences);
  const sourceWords = toArray(entry.words);
  const sourceParts =
    sourceSentences.length > 0 ? sourceSentences : sourceWords;

  if (sourceParts.length === 0) {
    return { changed: false, value: entry };
  }

  const normalizedSentences = sourceParts
    .map((part, index) => {
      const partRecord = toRecord(part);
      if (Object.keys(partRecord).length === 0) {
        return null;
      }

      return {
        ...partRecord,
        order: toOrderLabel(partRecord.order, index + 1),
      };
    })
    .filter(
      (part): part is Record<string, unknown> =>
        Boolean(part) && Object.keys(part).length > 0,
    );

  if (normalizedSentences.length === 0) {
    return { changed: false, value: entry };
  }

  const validOrders = sortOrderLabels(
    normalizedSentences.map((sentence) => toOrderLabel(sentence.order, 1)),
  );
  const resolvedOrder = resolveAnswerOrder(entry, validOrders);

  const nextEntry: Record<string, unknown> = {
    ...entry,
    sentences: normalizedSentences,
    answerOrder: resolvedOrder,
    answerSequence: resolvedOrder.join(""),
  };

  const changed = JSON.stringify(nextEntry) !== JSON.stringify(entry);
  return {
    changed,
    value: changed ? nextEntry : entry,
  };
}

function normalizeEntryArray(value: unknown) {
  const entries = toArray(value);
  if (entries.length === 0) {
    return { changed: false, value: [] as Record<string, unknown>[] };
  }

  let changed = false;
  const normalized = entries.map((entry) => {
    const normalizedEntry = normalizeEntry(entry);
    if (normalizedEntry.changed) {
      changed = true;
    }

    return normalizedEntry.value;
  });

  return { changed, value: normalized };
}

async function run() {
  const options = parseCliOptions(process.argv.slice(2));
  const db = ensureFirestore(options);

  console.log("Firestore rearrange-sentences sequence migration");
  console.log(`Mode: ${options.execute ? "EXECUTE" : "DRY RUN"}`);
  if (options.limit) {
    console.log(`Limit: ${options.limit}`);
  }

  const snapshot = await db
    .collection("exercises")
    .where("type", "==", "rearrange-sentences")
    .get();

  const docs = snapshot.docs;
  if (docs.length === 0) {
    console.log("No Firestore rearrange-sentences docs found.");
    return;
  }

  let scanned = 0;
  let changedDocs = 0;

  for (const doc of docs) {
    if (options.limit && scanned >= options.limit) {
      break;
    }

    scanned += 1;

    const data = toRecord(doc.data());

    const questionsResult = normalizeEntryArray(data.questions);
    const examplesResult = normalizeEntryArray(data.examples);
    const exampleResult = normalizeEntry(data.example);

    const patch: Record<string, unknown> = {};
    if (questionsResult.changed) {
      patch.questions = questionsResult.value;
    }
    if (examplesResult.changed) {
      patch.examples = examplesResult.value;
    }
    if (exampleResult.changed) {
      patch.example = exampleResult.value;
    }

    if (Object.keys(patch).length === 0) {
      if (options.verbose) {
        console.log(`unchanged: ${doc.id}`);
      }
      continue;
    }

    changedDocs += 1;

    if (options.execute) {
      await doc.ref.set(patch, { merge: true });
    }

    console.log(`${options.execute ? "updated" : "would-update"}: ${doc.id}`);
  }

  console.log("Migration summary");
  console.log(`- scanned docs: ${scanned}`);
  console.log(`- changed docs: ${changedDocs}`);
}

run().catch((error) => {
  console.error("Firestore migration failed", error);
  process.exitCode = 1;
});
