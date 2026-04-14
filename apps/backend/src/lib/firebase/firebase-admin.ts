import fs from "node:fs";
import path from "node:path";
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import type { ServiceAccount } from "firebase-admin";
import config from "@/app/config/index.js";

let initialized = false;

function resolveServiceAccountPath(inputPath: string): string | null {
  if (!inputPath.trim()) {
    return null;
  }

  if (path.isAbsolute(inputPath) && fs.existsSync(inputPath)) {
    return inputPath;
  }

  const cwdPath = path.resolve(process.cwd(), inputPath);
  if (fs.existsSync(cwdPath)) {
    return cwdPath;
  }

  const workspaceRootPath = path.resolve(process.cwd(), "..", "..", inputPath);
  if (fs.existsSync(workspaceRootPath)) {
    return workspaceRootPath;
  }

  return null;
}

function ensureFirebaseAdminApp(): void {
  if (initialized && getApps().length > 0) {
    return;
  }

  if (getApps().length > 0) {
    initialized = true;
    return;
  }

  const projectId = config.firebase.projectId || undefined;
  const rawServiceAccountPath = config.firebase.serviceAccountPath || "";
  const resolvedServiceAccountPath = resolveServiceAccountPath(
    rawServiceAccountPath,
  );

  if (resolvedServiceAccountPath) {
    const serviceAccountRaw = fs.readFileSync(
      resolvedServiceAccountPath,
      "utf8",
    );
    const serviceAccount = JSON.parse(serviceAccountRaw) as ServiceAccount;

    initializeApp({
      ...(projectId ? { projectId } : {}),
      credential: cert(serviceAccount),
    });
    initialized = true;
    return;
  }

  initializeApp({
    ...(projectId ? { projectId } : {}),
    credential: applicationDefault(),
  });
  initialized = true;
}

export function getFirebaseAdminAuth() {
  ensureFirebaseAdminApp();
  return getAuth();
}

export function getFirebaseAdminFirestore() {
  ensureFirebaseAdminApp();
  return getFirestore();
}
