import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  Binary,
  BSONRegExp,
  Decimal128,
  Double,
  EJSON,
  Int32,
  Long,
  ObjectId,
  Timestamp,
} from "bson";
import dotenv from "dotenv";
import {
  applicationDefault,
  cert,
  initializeApp,
  type AppOptions,
  type ServiceAccount,
} from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");
const workspaceRoot = path.resolve(__dirname, "../../..");

dotenv.config({ path: path.resolve(backendRoot, ".env") });

type CliOptions = {
  inputDir: string;
  dryRun: boolean;
  projectId?: string;
  serviceAccountPath?: string;
  collections?: Set<string>;
  dropMongoIdField: boolean;
  stripMongoVersionField: boolean;
  keepPasswordHash: boolean;
  exportConvertedDir?: string;
  showHelp: boolean;
};

type PreparedDoc = {
  docId: string;
  data: Record<string, unknown>;
};

type CollectionStats = {
  collection: string;
  sourceFile: string;
  documents: number;
};

const MAX_FIRESTORE_DOC_ID_BYTES = 1500;
const COLLECTION_NAME_MAP: Record<string, string> = {
  grammars: "grammar",
  feedbacks: "feedback",
};
const PROGRESS_COLLECTION_SOURCE = "progresses";
const PROGRESS_SUBCOLLECTION = "progress";

function printUsage(): void {
  console.log(`
Import MongoDB canonical JSON backup into Firestore.

Usage:
  npm run firestore:import:canonical -- [options]

Options:
  --input-dir <path>            Directory containing canonical JSON backups.
                                Default: ../../../HSKAcademyDB
  --collections <a,b,c>         Comma-separated collection names to import.
                                Example: users,courses,lessons
  --project-id <id>             Firebase project id (optional if in service account).
  --service-account <path>      Path to Firebase service account JSON file.
  --dry-run                     Parse + convert only. No Firestore writes.
  --preview                     Alias of --dry-run.
  --drop-mongo-id-field         Remove _id from document data after using it as doc id.
  --keep-version-field          Keep Mongo __v field (default removes __v).
  --keep-password-hash          Keep legacy passwordHash in users/admins docs.
  --export-converted-dir <path> Write converted JSON snapshots per collection.
  --help                        Show this help.

Environment variable fallbacks:
  FIRESTORE_IMPORT_INPUT_DIR
  FIREBASE_PROJECT_ID
  FIREBASE_SERVICE_ACCOUNT_PATH
  FIRESTORE_IMPORT_COLLECTIONS
  FIRESTORE_IMPORT_DRY_RUN=true
  FIRESTORE_IMPORT_KEEP_PASSWORD_HASH=true
  FIRESTORE_CONVERTED_OUTPUT_DIR
`);
}

function parseCsvSet(value: string | undefined): Set<string> | undefined {
  if (!value) {
    return undefined;
  }

  const tokens = value
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0);

  if (tokens.length === 0) {
    return undefined;
  }

  return new Set(tokens);
}

function parseBooleanAssignment(argument: string): boolean {
  const [, rawValue] = argument.split("=");
  if (!rawValue) {
    return true;
  }

  const normalized = rawValue.trim().toLowerCase();
  if (normalized === "true" || normalized === "1" || normalized === "yes") {
    return true;
  }
  if (normalized === "false" || normalized === "0" || normalized === "no") {
    return false;
  }

  throw new Error(`Invalid boolean value in ${argument}`);
}

function requireValue(argv: string[], argIndex: number, flag: string): string {
  const value = argv[argIndex + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function parseCliOptions(argv: string[]): CliOptions {
  const options: CliOptions = {
    inputDir:
      process.env.FIRESTORE_IMPORT_INPUT_DIR ??
      path.resolve(workspaceRoot, "HSKAcademyDB"),
    dryRun: process.env.FIRESTORE_IMPORT_DRY_RUN === "true",
    projectId: process.env.FIREBASE_PROJECT_ID,
    serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
    collections: parseCsvSet(process.env.FIRESTORE_IMPORT_COLLECTIONS),
    dropMongoIdField: false,
    stripMongoVersionField: true,
    keepPasswordHash:
      process.env.FIRESTORE_IMPORT_KEEP_PASSWORD_HASH === "true",
    exportConvertedDir: process.env.FIRESTORE_CONVERTED_OUTPUT_DIR,
    showHelp: false,
  };

  let index = 0;
  while (index < argv.length) {
    const arg = argv[index];

    if (arg === "--") {
      index += 1;
      continue;
    }

    if (arg.startsWith("--dry-run=")) {
      options.dryRun = parseBooleanAssignment(arg);
      index += 1;
      continue;
    }

    if (arg.startsWith("--preview=")) {
      options.dryRun = parseBooleanAssignment(arg);
      index += 1;
      continue;
    }

    switch (arg) {
      case "--input-dir":
        options.inputDir = requireValue(argv, index, arg);
        index += 2;
        break;
      case "--collections":
        options.collections = parseCsvSet(requireValue(argv, index, arg));
        index += 2;
        break;
      case "--project-id":
        options.projectId = requireValue(argv, index, arg);
        index += 2;
        break;
      case "--service-account":
        options.serviceAccountPath = requireValue(argv, index, arg);
        index += 2;
        break;
      case "--dry-run":
      case "--preview":
        options.dryRun = true;
        index += 1;
        break;
      case "--drop-mongo-id-field":
        options.dropMongoIdField = true;
        index += 1;
        break;
      case "--keep-version-field":
        options.stripMongoVersionField = false;
        index += 1;
        break;
      case "--keep-password-hash":
        options.keepPasswordHash = true;
        index += 1;
        break;
      case "--export-converted-dir":
        options.exportConvertedDir = requireValue(argv, index, arg);
        index += 2;
        break;
      case "--help":
        options.showHelp = true;
        index += 1;
        break;
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function resolveAbsolutePath(candidate: string): string {
  return path.isAbsolute(candidate)
    ? candidate
    : path.resolve(process.cwd(), candidate);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeBsonValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (value instanceof Date) {
    return value;
  }

  if (value instanceof ObjectId) {
    return value.toHexString();
  }

  if (value instanceof Decimal128) {
    return value.toString();
  }

  if (value instanceof Int32 || value instanceof Double) {
    return value.valueOf();
  }

  if (value instanceof Long) {
    const asBigInt =
      typeof value.toBigInt === "function"
        ? value.toBigInt()
        : BigInt(value.toString());
    const maxSafe = BigInt(Number.MAX_SAFE_INTEGER);
    const minSafe = BigInt(Number.MIN_SAFE_INTEGER);

    if (asBigInt > maxSafe || asBigInt < minSafe) {
      return asBigInt.toString();
    }

    return Number(asBigInt);
  }

  if (value instanceof Binary) {
    return Buffer.from(value.buffer);
  }

  if (value instanceof Uint8Array) {
    return Buffer.from(value);
  }

  if (value instanceof BSONRegExp) {
    return `/${value.pattern}/${value.options}`;
  }

  if (value instanceof Timestamp) {
    return {
      seconds: value.getHighBitsUnsigned(),
      increment: value.getLowBitsUnsigned(),
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => {
      const normalized = normalizeBsonValue(item);
      return normalized === undefined ? null : normalized;
    });
  }

  if (isRecord(value)) {
    const normalizedObject: Record<string, unknown> = {};

    for (const [key, nestedValue] of Object.entries(value)) {
      const normalized = normalizeBsonValue(nestedValue);
      if (normalized !== undefined) {
        normalizedObject[key] = normalized;
      }
    }

    return normalizedObject;
  }

  return value;
}

function sanitizeFirestoreDocId(candidate: string): string {
  const withoutSlashes = candidate.replaceAll("/", "_").trim();

  if (withoutSlashes.length === 0) {
    return randomUUID();
  }

  if (Buffer.byteLength(withoutSlashes, "utf8") > MAX_FIRESTORE_DOC_ID_BYTES) {
    return `${withoutSlashes.slice(0, 80)}_${randomUUID()}`;
  }

  return withoutSlashes;
}

function deriveDocumentId(sourceDocument: Record<string, unknown>): string {
  const rawId = sourceDocument._id;
  if (rawId === undefined || rawId === null) {
    return randomUUID();
  }

  const normalized = normalizeBsonValue(rawId);

  if (typeof normalized === "string") {
    return sanitizeFirestoreDocId(normalized);
  }

  if (
    typeof normalized === "number" ||
    typeof normalized === "boolean" ||
    typeof normalized === "bigint"
  ) {
    return sanitizeFirestoreDocId(String(normalized));
  }

  if (normalized instanceof Date) {
    return sanitizeFirestoreDocId(normalized.toISOString());
  }

  return sanitizeFirestoreDocId(JSON.stringify(normalized));
}

function prepareDocument(source: unknown, options: CliOptions): PreparedDoc {
  if (!isRecord(source)) {
    return {
      docId: randomUUID(),
      data: { value: normalizeBsonValue(source) },
    };
  }

  const normalized = normalizeBsonValue(source);
  const normalizedData = isRecord(normalized)
    ? { ...normalized }
    : { value: normalized };

  if (options.stripMongoVersionField) {
    delete normalizedData.__v;
  }

  if (options.dropMongoIdField) {
    delete normalizedData._id;
  }

  return {
    docId: deriveDocumentId(source),
    data: normalizedData,
  };
}

function stripSensitiveFieldsByCollection(
  data: Record<string, unknown>,
  sourceCollectionName: string,
  options: CliOptions,
): void {
  if (options.keepPasswordHash) {
    return;
  }

  if (sourceCollectionName === "users" || sourceCollectionName === "admins") {
    delete data.passwordHash;
  }
}

function getCollectionNameFromFile(filePath: string): string {
  const fileName = path.basename(filePath);
  const noExt = fileName.replace(/\.json$/i, "");
  const parts = noExt.split(".");
  const tail = parts[parts.length - 1] ?? noExt;
  return tail.toLowerCase();
}

function getTargetCollectionName(sourceCollectionName: string): string {
  return COLLECTION_NAME_MAP[sourceCollectionName] ?? sourceCollectionName;
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

async function parseCanonicalFile(filePath: string): Promise<unknown[]> {
  const rawContent = (await fs.readFile(filePath, "utf8"))
    .replace(/^\uFEFF/, "")
    .trim();

  if (rawContent.length === 0) {
    return [];
  }

  try {
    const parsed = EJSON.parse(rawContent, { relaxed: false });

    if (Array.isArray(parsed)) {
      return parsed;
    }

    if (isRecord(parsed)) {
      if (Array.isArray(parsed.documents)) {
        return parsed.documents;
      }
      return [parsed];
    }

    return [parsed];
  } catch {
    const lines = rawContent
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (lines.length === 0) {
      return [];
    }

    return lines.map((line, index) => {
      try {
        return EJSON.parse(line, { relaxed: false });
      } catch (lineError) {
        const message =
          lineError instanceof Error
            ? lineError.message
            : "Unknown parse error";
        throw new Error(
          `Failed to parse ${path.basename(filePath)} line ${index + 1}: ${message}`,
        );
      }
    });
  }
}

async function listBackupJsonFiles(inputDir: string): Promise<string[]> {
  const entries = await fs.readdir(inputDir, { withFileTypes: true });

  return entries
    .filter((entry) => {
      if (!entry.isFile()) {
        return false;
      }
      if (!entry.name.toLowerCase().endsWith(".json")) {
        return false;
      }
      return /^HSKAcademy\..+\.json$/i.test(entry.name);
    })
    .map((entry) => path.join(inputDir, entry.name))
    .sort((left, right) => left.localeCompare(right));
}

function shouldImportCollection(
  collectionName: string,
  selectedCollections: Set<string> | undefined,
): boolean {
  if (!selectedCollections || selectedCollections.size === 0) {
    return true;
  }

  return selectedCollections.has(collectionName.toLowerCase());
}

async function createFirestoreClient(options: CliOptions): Promise<Firestore> {
  const appOptions: AppOptions = {};

  if (options.serviceAccountPath) {
    const absoluteServiceAccountPath = resolveAbsolutePath(
      options.serviceAccountPath,
    );
    const serviceAccount = JSON.parse(
      await fs.readFile(absoluteServiceAccountPath, "utf8"),
    ) as ServiceAccount;

    appOptions.credential = cert(serviceAccount);
    if (!options.projectId && serviceAccount.project_id) {
      appOptions.projectId = serviceAccount.project_id;
    }
  } else {
    appOptions.credential = applicationDefault();
  }

  if (options.projectId) {
    appOptions.projectId = options.projectId;
  }

  if (!appOptions.projectId) {
    console.warn(
      "[warn] No project id provided. The SDK will attempt auto-detection from credentials.",
    );
  }

  const app = initializeApp(appOptions);
  return getFirestore(app);
}

function jsonReplacer(_key: string, value: unknown): unknown {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Buffer.isBuffer(value)) {
    return value.toString("base64");
  }

  return value;
}

async function run(): Promise<void> {
  const options = parseCliOptions(process.argv.slice(2));

  if (options.showHelp) {
    printUsage();
    return;
  }

  const inputDir = resolveAbsolutePath(options.inputDir);
  const outputDir = options.exportConvertedDir
    ? resolveAbsolutePath(options.exportConvertedDir)
    : undefined;

  const files = await listBackupJsonFiles(inputDir);

  if (files.length === 0) {
    throw new Error(
      `No backup JSON files found in ${inputDir}. Expected files like HSKAcademy.users.json`,
    );
  }

  if (outputDir) {
    await fs.mkdir(outputDir, { recursive: true });
  }

  const firestore = options.dryRun
    ? null
    : await createFirestoreClient(options);
  const bulkWriter = firestore?.bulkWriter();

  bulkWriter?.onWriteError((error) => {
    const shouldRetry = error.failedAttempts < 3;
    console.error(
      `[write-error] path=${error.documentRef.path} code=${error.code} attempts=${error.failedAttempts} retry=${shouldRetry} message=${error.message}`,
    );
    return shouldRetry;
  });

  const stats: CollectionStats[] = [];
  let totalDocuments = 0;

  for (const filePath of files) {
    const collectionName = getCollectionNameFromFile(filePath);
    const targetCollectionName = getTargetCollectionName(collectionName);

    if (!shouldImportCollection(collectionName, options.collections)) {
      continue;
    }

    const sourceDocuments = await parseCanonicalFile(filePath);
    const exportRows: Array<Record<string, unknown>> = [];

    for (const sourceDocument of sourceDocuments) {
      const prepared = prepareDocument(sourceDocument, options);
      stripSensitiveFieldsByCollection(prepared.data, collectionName, options);
      totalDocuments += 1;

      if (bulkWriter && firestore) {
        if (collectionName === PROGRESS_COLLECTION_SOURCE) {
          const userId = asNonEmptyString(prepared.data.user);
          const courseId = asNonEmptyString(prepared.data.course);

          if (!userId || !courseId) {
            throw new Error(
              `Progress document ${prepared.docId} is missing user or course fields.`,
            );
          }

          bulkWriter.set(
            firestore
              .collection("users")
              .doc(userId)
              .collection(PROGRESS_SUBCOLLECTION)
              .doc(courseId),
            prepared.data,
          );
        } else {
          bulkWriter.set(
            firestore.collection(targetCollectionName).doc(prepared.docId),
            prepared.data,
          );
        }
      }

      if (outputDir) {
        exportRows.push({ id: prepared.docId, ...prepared.data });
      }
    }

    if (outputDir) {
      const targetPath = path.join(
        outputDir,
        `${targetCollectionName}.firestore.json`,
      );
      await fs.writeFile(
        targetPath,
        JSON.stringify(exportRows, jsonReplacer, 2),
        "utf8",
      );
    }

    stats.push({
      collection:
        collectionName === PROGRESS_COLLECTION_SOURCE
          ? `users/*/${PROGRESS_SUBCOLLECTION}`
          : targetCollectionName,
      sourceFile: path.basename(filePath),
      documents: sourceDocuments.length,
    });

    console.log(
      `[collection:${stats[stats.length - 1]?.collection ?? targetCollectionName}] ${sourceDocuments.length} documents parsed${options.dryRun ? " (dry-run)" : ""}`,
    );
  }

  if (stats.length === 0) {
    throw new Error(
      "No collections matched your --collections filter. Nothing to import.",
    );
  }

  if (bulkWriter) {
    await bulkWriter.close();
  }

  console.log("\nSummary");
  for (const row of stats) {
    console.log(
      `- ${row.collection}: ${row.documents} docs from ${row.sourceFile}`,
    );
  }
  console.log(`Total documents: ${totalDocuments}`);
  console.log(options.dryRun ? "Mode: dry-run" : "Mode: imported to Firestore");
}

run().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[fatal] ${message}`);
  process.exit(1);
});
