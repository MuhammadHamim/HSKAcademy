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

function normalizeServiceAccount(
  candidate: Record<string, unknown>,
): ServiceAccount | null {
  const projectIdRaw = candidate.project_id ?? candidate.projectId;
  const clientEmailRaw = candidate.client_email ?? candidate.clientEmail;
  const privateKeyRaw = candidate.private_key ?? candidate.privateKey;

  const projectId =
    typeof projectIdRaw === "string" ? projectIdRaw.trim() : "";
  const clientEmail =
    typeof clientEmailRaw === "string" ? clientEmailRaw.trim() : "";
  const privateKey =
    typeof privateKeyRaw === "string"
      ? privateKeyRaw.replace(/\\n/g, "\n").trim()
      : "";

  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }

  return {
    projectId,
    clientEmail,
    privateKey,
  };
}

function parseServiceAccountJson(rawValue: string): ServiceAccount | null {
  const normalized = rawValue.trim();
  if (!normalized) {
    return null;
  }

  const candidatePayloads = [normalized];

  if (!normalized.startsWith("{")) {
    try {
      const decoded = Buffer.from(normalized, "base64").toString("utf8").trim();
      if (decoded) {
        candidatePayloads.push(decoded);
      }
    } catch {
      // Ignore non-base64 payloads and continue with raw content.
    }
  }

  for (const payload of candidatePayloads) {
    try {
      const parsed = JSON.parse(payload) as unknown;
      if (!parsed || typeof parsed !== "object") {
        continue;
      }

      const normalizedAccount = normalizeServiceAccount(
        parsed as Record<string, unknown>,
      );
      if (normalizedAccount) {
        return normalizedAccount;
      }
    } catch {
      // Try the next candidate payload.
    }
  }

  return null;
}

function resolveServiceAccountFromEnv(): ServiceAccount | null {
  const rawCandidates = [
    config.firebase.serviceAccountJson,
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON,
  ]
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter((value, index, list) => value.length > 0 && list.indexOf(value) === index);

  if (rawCandidates.length === 0) {
    return null;
  }

  for (const rawCandidate of rawCandidates) {
    const parsed = parseServiceAccountJson(rawCandidate);
    if (parsed) {
      return parsed;
    }
  }

  throw new Error(
    "Firebase Admin service account JSON is provided but invalid. Set FIREBASE_SERVICE_ACCOUNT_JSON to a valid JSON payload (or base64-encoded JSON).",
  );
}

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
  const serviceAccountFromEnv = resolveServiceAccountFromEnv();

  if (serviceAccountFromEnv) {
    initializeApp({
      ...(projectId ? { projectId } : {}),
      credential: cert(serviceAccountFromEnv),
    });
    initialized = true;
    return;
  }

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
