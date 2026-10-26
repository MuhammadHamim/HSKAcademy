import "dotenv/config";
import path from "node:path";
import { readFile } from "node:fs/promises";
import {
  cert,
  getApps,
  initializeApp,
  type ServiceAccount,
} from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const workspaceRoot = path.resolve(import.meta.dirname, "../../..");
const shouldExecute = process.argv.includes("--execute");

function resolveServiceAccountPath(): string {
  const configuredPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
  if (!configuredPath) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_PATH is required.");
  }

  return path.isAbsolute(configuredPath)
    ? configuredPath
    : path.resolve(workspaceRoot, configuredPath);
}

async function getFirestoreClient() {
  if (getApps().length === 0) {
    const serviceAccount = JSON.parse(
      await readFile(resolveServiceAccountPath(), "utf8"),
    ) as ServiceAccount;

    initializeApp({
      credential: cert(serviceAccount),
      ...(process.env.FIREBASE_PROJECT_ID?.trim()
        ? { projectId: process.env.FIREBASE_PROJECT_ID.trim() }
        : {}),
    });
  }

  return getFirestore();
}

async function migrateFeedback() {
  const firestore = await getFirestoreClient();
  const snapshot = await firestore.collection("feedback").get();
  const batch = firestore.batch();
  let changed = 0;

  for (const document of snapshot.docs) {
    const data = document.data();
    const patch: Record<string, unknown> = {};

    if (
      data.status !== "new" &&
      data.status !== "reviewed" &&
      data.status !== "resolved"
    ) {
      patch.status = "new";
    }

    if (!Array.isArray(data.messages)) {
      patch.messages = [];
    }

    if (Object.keys(patch).length === 0) {
      continue;
    }

    changed += 1;
    if (shouldExecute) {
      batch.set(document.ref, patch, { merge: true });
    }
  }

  if (shouldExecute && changed > 0) {
    await batch.commit();
  }

  console.log(
    `${shouldExecute ? "Updated" : "Would update"} ${changed} of ${snapshot.size} feedback documents.`,
  );
}

migrateFeedback().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
