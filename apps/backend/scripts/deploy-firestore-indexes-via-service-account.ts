import dotenv from "dotenv";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { GoogleAuth } from "google-auth-library";

type FirestoreIndexField = {
  fieldPath: string;
  order?: "ASCENDING" | "DESCENDING";
  arrayConfig?: "CONTAINS";
  vectorConfig?: unknown;
};

type FirestoreCompositeIndex = {
  collectionGroup: string;
  queryScope: "COLLECTION" | "COLLECTION_GROUP";
  fields: FirestoreIndexField[];
};

type FirestoreIndexesFile = {
  indexes: FirestoreCompositeIndex[];
  fieldOverrides?: unknown[];
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");
const workspaceRoot = path.resolve(__dirname, "../../..");

dotenv.config({ path: path.resolve(backendRoot, ".env") });

function asNonEmptyString(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    return "";
  }

  return value.trim();
}

function assertIndexShape(
  index: FirestoreCompositeIndex,
  position: number,
): void {
  if (!asNonEmptyString(index.collectionGroup)) {
    throw new Error(`Invalid collectionGroup at indexes[${position}]`);
  }

  if (
    index.queryScope !== "COLLECTION" &&
    index.queryScope !== "COLLECTION_GROUP"
  ) {
    throw new Error(`Invalid queryScope at indexes[${position}]`);
  }

  if (!Array.isArray(index.fields) || index.fields.length === 0) {
    throw new Error(`Invalid fields at indexes[${position}]`);
  }

  for (const [fieldPos, field] of index.fields.entries()) {
    if (!asNonEmptyString(field.fieldPath)) {
      throw new Error(
        `Invalid fieldPath at indexes[${position}].fields[${fieldPos}]`,
      );
    }

    if (!field.order && !field.arrayConfig && !field.vectorConfig) {
      throw new Error(
        `Field must include order/arrayConfig/vectorConfig at indexes[${position}].fields[${fieldPos}]`,
      );
    }
  }
}

async function loadIndexesFile(
  indexesPath: string,
): Promise<FirestoreIndexesFile> {
  const raw = await fs.readFile(indexesPath, "utf8");
  const parsed = JSON.parse(raw) as FirestoreIndexesFile;

  if (!Array.isArray(parsed.indexes)) {
    throw new Error("firestore.indexes.json is missing indexes[]");
  }

  for (const [indexPos, indexValue] of parsed.indexes.entries()) {
    assertIndexShape(indexValue, indexPos);
  }

  return parsed;
}

function isAlreadyExistsResponse(status: number, payload: unknown): boolean {
  if (status === 409) {
    return true;
  }

  if (!payload || typeof payload !== "object") {
    return false;
  }

  const root = payload as {
    error?: {
      status?: string;
      message?: string;
      details?: Array<{ reason?: string }>;
    };
  };

  const statusText = asNonEmptyString(root.error?.status).toUpperCase();
  const message = asNonEmptyString(root.error?.message).toUpperCase();
  const reasons = (root.error?.details ?? [])
    .map((entry) => asNonEmptyString(entry.reason).toUpperCase())
    .filter(Boolean);

  return (
    statusText.includes("ALREADY_EXISTS") ||
    message.includes("ALREADY_EXISTS") ||
    reasons.some((reason) => reason.includes("ALREADY_EXISTS"))
  );
}

async function createIndex(options: {
  projectId: string;
  accessToken: string;
  index: FirestoreCompositeIndex;
}): Promise<{ created: boolean; operationName?: string }> {
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(options.projectId)}/databases/(default)/collectionGroups/${encodeURIComponent(options.index.collectionGroup)}/indexes`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      queryScope: options.index.queryScope,
      fields: options.index.fields,
    }),
  });

  const text = await response.text();
  let payload: unknown = null;

  if (text.length > 0) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (response.ok) {
    const operation = payload as { name?: string };
    return {
      created: true,
      operationName: asNonEmptyString(operation?.name) || undefined,
    };
  }

  if (isAlreadyExistsResponse(response.status, payload)) {
    return { created: false };
  }

  const fallbackMessage =
    typeof payload === "string" ? payload : JSON.stringify(payload);
  throw new Error(
    `Failed to create index for ${options.index.collectionGroup}. HTTP ${response.status}. ${fallbackMessage}`,
  );
}

async function run(): Promise<void> {
  const projectId = asNonEmptyString(process.env.FIREBASE_PROJECT_ID);
  const serviceAccountPath = asNonEmptyString(
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
  );

  if (!projectId) {
    throw new Error("FIREBASE_PROJECT_ID is required in apps/backend/.env");
  }

  if (!serviceAccountPath) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_PATH is required in apps/backend/.env",
    );
  }

  const absoluteServiceAccountPath = path.isAbsolute(serviceAccountPath)
    ? serviceAccountPath
    : path.resolve(workspaceRoot, serviceAccountPath);

  const serviceAccount = JSON.parse(
    await fs.readFile(absoluteServiceAccountPath, "utf8"),
  ) as {
    client_email?: string;
    private_key?: string;
  };

  if (
    !asNonEmptyString(serviceAccount.client_email) ||
    !asNonEmptyString(serviceAccount.private_key)
  ) {
    throw new Error("Service account file is missing client_email/private_key");
  }

  const auth = new GoogleAuth({
    credentials: {
      client_email: serviceAccount.client_email,
      private_key: serviceAccount.private_key,
    },
    scopes: ["https://www.googleapis.com/auth/cloud-platform"],
  });

  const accessTokenResult = await auth.getAccessToken();
  const accessToken = asNonEmptyString(accessTokenResult);

  if (!accessToken) {
    throw new Error("Failed to obtain access token from service account");
  }

  const indexesPath = path.resolve(workspaceRoot, "firestore.indexes.json");
  const indexesFile = await loadIndexesFile(indexesPath);

  let createdCount = 0;
  let existingCount = 0;

  for (const index of indexesFile.indexes) {
    const result = await createIndex({
      projectId,
      accessToken,
      index,
    });

    if (result.created) {
      createdCount += 1;
      console.log(
        `[created] ${index.collectionGroup} (${index.fields
          .map((field) => field.fieldPath)
          .join(
            ", ",
          )})${result.operationName ? ` op=${result.operationName}` : ""}`,
      );
    } else {
      existingCount += 1;
      console.log(
        `[exists] ${index.collectionGroup} (${index.fields
          .map((field) => field.fieldPath)
          .join(", ")})`,
      );
    }
  }

  console.log("\nFirestore index deployment summary");
  console.log(`- total in file: ${indexesFile.indexes.length}`);
  console.log(`- created now: ${createdCount}`);
  console.log(`- already existed: ${existingCount}`);
  console.log(
    "Note: Newly created indexes can take a few minutes to build before queries succeed.",
  );
}

run().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[fatal] ${message}`);
  process.exit(1);
});
