import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";
import {
  applicationDefault,
  cert,
  initializeApp,
  type App,
  type AppOptions,
  type ServiceAccount,
} from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const MAX_LISTENING_AUDIO_TRACKS = 5;
const LESSON_COLLECTION = "lessons";
const BATCH_LIMIT = 400;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

dotenv.config({ path: path.resolve(backendRoot, ".env") });

type CliOptions = {
  dryRun: boolean;
  projectId?: string;
  serviceAccountPath?: string;
};

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeUrlList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const deduped = new Set<string>();
  const normalized: string[] = [];

  for (const item of value) {
    const candidate = normalizeString(item);
    if (!candidate || deduped.has(candidate)) {
      continue;
    }

    deduped.add(candidate);
    normalized.push(candidate);

    if (normalized.length >= MAX_LISTENING_AUDIO_TRACKS) {
      break;
    }
  }

  return normalized;
}

function parseCliOptions(argv: string[]): CliOptions {
  const options: CliOptions = {
    dryRun: process.env.DRY_RUN === "true",
    projectId: process.env.FIREBASE_PROJECT_ID,
    serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
  };

  let index = 0;
  while (index < argv.length) {
    const arg = argv[index];

    if (arg === "--dry-run") {
      options.dryRun = true;
      index += 1;
      continue;
    }

    if (arg === "--project-id") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("Missing value for --project-id");
      }

      options.projectId = value;
      index += 2;
      continue;
    }

    if (arg === "--service-account") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("Missing value for --service-account");
      }

      options.serviceAccountPath = value;
      index += 2;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return options;
}

async function initializeFirebase(options: CliOptions): Promise<App> {
  const appOptions: AppOptions = {};

  if (options.serviceAccountPath) {
    const resolvedPath = path.isAbsolute(options.serviceAccountPath)
      ? options.serviceAccountPath
      : path.resolve(process.cwd(), options.serviceAccountPath);

    const raw = await fs.readFile(resolvedPath, "utf8");
    const parsed = JSON.parse(raw) as ServiceAccount;

    appOptions.credential = cert(parsed);

    if (!options.projectId && parsed.project_id) {
      appOptions.projectId = parsed.project_id;
    }
  } else {
    appOptions.credential = applicationDefault();
  }

  if (options.projectId) {
    appOptions.projectId = options.projectId;
  }

  return initializeApp(appOptions);
}

async function run(): Promise<void> {
  const options = parseCliOptions(process.argv.slice(2));
  const app = await initializeFirebase(options);
  const firestore = getFirestore(app);

  console.log(
    `[backfill] Starting lesson listening audio playlist backfill (dryRun=${options.dryRun ? "true" : "false"})`,
  );

  const snapshot = await firestore.collection(LESSON_COLLECTION).get();

  let inspected = 0;
  let updated = 0;
  let skipped = 0;

  let batch = firestore.batch();
  let pendingWrites = 0;

  for (const docSnapshot of snapshot.docs) {
    inspected += 1;
    const data = docSnapshot.data();

    const currentSingle = normalizeString(data.listeningAudioUrl);
    const currentList = normalizeUrlList(data.listeningAudioUrls);

    const nextList =
      currentList.length > 0
        ? currentList
        : currentSingle
          ? [currentSingle]
          : [];
    const nextSingle = nextList[0] ?? "";

    const listChanged =
      JSON.stringify(currentList) !== JSON.stringify(nextList);
    const singleChanged = currentSingle !== nextSingle;

    if (!listChanged && !singleChanged) {
      skipped += 1;
      continue;
    }

    updated += 1;

    if (!options.dryRun) {
      const lessonRef = firestore
        .collection(LESSON_COLLECTION)
        .doc(docSnapshot.id);

      if (nextList.length > 0) {
        batch.update(lessonRef, {
          listeningAudioUrls: nextList,
          listeningAudioUrl: nextSingle,
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else {
        batch.update(lessonRef, {
          listeningAudioUrls: FieldValue.delete(),
          listeningAudioUrl: FieldValue.delete(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      pendingWrites += 1;

      if (pendingWrites >= BATCH_LIMIT) {
        await batch.commit();
        batch = firestore.batch();
        pendingWrites = 0;
      }
    }
  }

  if (!options.dryRun && pendingWrites > 0) {
    await batch.commit();
  }

  console.log(`[backfill] inspected=${inspected}`);
  console.log(`[backfill] updated=${updated}`);
  console.log(`[backfill] skipped=${skipped}`);
  console.log("[backfill] Completed.");
}

run().catch((error: unknown) => {
  const message =
    error instanceof Error ? `${error.name}: ${error.message}` : String(error);

  console.error(`[backfill] Failed: ${message}`);
  process.exitCode = 1;
});
