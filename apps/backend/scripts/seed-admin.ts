/**
 * Admin seed script — creates the initial admin user.
 * Run once: npm run seed:admin (from workspace root)
 */
import "reflect-metadata";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import fs from "node:fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import type { ServiceAccount } from "firebase-admin";
import { AdminModel } from "../src/app/modules/admin/admin.model.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });
const workspaceRoot = path.resolve(__dirname, "../..", "..");

const MONGODB_URI =
  process.env.MONGODB_URI ?? "mongodb://localhost:27017/hsk-academy";
const EMAIL = process.env.SEED_ADMIN_EMAIL ?? "hamim.me01@gmail.com";
const PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "h@mim.me";
const NAME = process.env.SEED_ADMIN_NAME ?? "HSK Admin";
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? "";
const FIREBASE_SERVICE_ACCOUNT_PATH =
  process.env.FIREBASE_SERVICE_ACCOUNT_PATH ?? "";

function toBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value !== "string") {
    return fallback;
  }

  const normalized = value.trim().toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) {
    return true;
  }

  if (["false", "0", "no", "off"].includes(normalized)) {
    return false;
  }

  return fallback;
}

const SEED_ADMIN_FIREBASE_ONLY = toBoolean(
  process.env.SEED_ADMIN_FIREBASE_ONLY,
  false,
);

const SEED_ADMIN_SYNC_FIREBASE = toBoolean(
  process.env.SEED_ADMIN_SYNC_FIREBASE,
  Boolean(
    FIREBASE_SERVICE_ACCOUNT_PATH || process.env.GOOGLE_APPLICATION_CREDENTIALS,
  ),
);

function resolveServiceAccountPath(inputPath: string): string | null {
  const normalized = inputPath.trim();
  if (!normalized) {
    return null;
  }

  if (path.isAbsolute(normalized) && fs.existsSync(normalized)) {
    return normalized;
  }

  const fromWorkspace = path.resolve(workspaceRoot, normalized);
  if (fs.existsSync(fromWorkspace)) {
    return fromWorkspace;
  }

  const fromBackend = path.resolve(__dirname, "..", normalized);
  if (fs.existsSync(fromBackend)) {
    return fromBackend;
  }

  return null;
}

function isFirebaseUserNotFound(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const code = (error as { code?: unknown }).code;
  return code === "auth/user-not-found";
}

async function seedMongoAdmin(): Promise<void> {
  await mongoose.connect(MONGODB_URI);
  console.log("✅ Connected to MongoDB");

  const existing = await AdminModel.findOne({
    email: EMAIL.toLowerCase(),
  }).exec();

  if (existing) {
    console.log(`⚠️  Mongo admin already exists: ${EMAIL}`);
    return;
  }

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  await AdminModel.create({
    email: EMAIL.toLowerCase(),
    name: NAME,
    passwordHash,
    createdBy: {
      source: "script",
      name: "seed-admin",
      email: EMAIL.toLowerCase(),
    },
  });

  console.log(`✅ Mongo admin created: ${EMAIL}`);
}

function ensureFirebaseApp() {
  if (getApps().length > 0) {
    return getApps()[0];
  }

  const resolvedServiceAccountPath = resolveServiceAccountPath(
    FIREBASE_SERVICE_ACCOUNT_PATH,
  );

  if (resolvedServiceAccountPath) {
    const serviceAccountRaw = fs.readFileSync(
      resolvedServiceAccountPath,
      "utf8",
    );
    const serviceAccount = JSON.parse(serviceAccountRaw) as ServiceAccount;

    return initializeApp({
      ...(FIREBASE_PROJECT_ID.trim()
        ? { projectId: FIREBASE_PROJECT_ID.trim() }
        : {}),
      credential: cert(serviceAccount),
    });
  }

  return initializeApp({
    ...(FIREBASE_PROJECT_ID.trim()
      ? { projectId: FIREBASE_PROJECT_ID.trim() }
      : {}),
    credential: applicationDefault(),
  });
}

async function seedFirebaseAdmin(): Promise<void> {
  const app = ensureFirebaseApp();
  const auth = getAuth(app);
  const firestore = getFirestore(app);
  const normalizedEmail = EMAIL.toLowerCase().trim();

  let userRecord = null as Awaited<
    ReturnType<typeof auth.getUserByEmail>
  > | null;

  try {
    userRecord = await auth.getUserByEmail(normalizedEmail);
    userRecord = await auth.updateUser(userRecord.uid, {
      displayName: NAME,
      password: PASSWORD,
      disabled: false,
      emailVerified: true,
    });
    console.log(`⚠️  Firebase Auth admin already exists: ${normalizedEmail}`);
  } catch (error) {
    if (!isFirebaseUserNotFound(error)) {
      throw error;
    }

    userRecord = await auth.createUser({
      email: normalizedEmail,
      password: PASSWORD,
      displayName: NAME,
      disabled: false,
      emailVerified: true,
    });
    console.log(`✅ Firebase Auth admin created: ${normalizedEmail}`);
  }

  await auth.setCustomUserClaims(userRecord.uid, {
    role: "admin",
    admin: true,
  });

  await firestore
    .collection("admins")
    .doc(userRecord.uid)
    .set(
      {
        email: normalizedEmail,
        name: NAME,
        role: "admin",
        status: "active",
        source: "seed-admin",
        createdBy: {
          source: "script",
          name: "seed-admin",
          email: normalizedEmail,
        },
        tokenVersion: 0,
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

  console.log(
    `✅ Firebase admins profile upserted: admins/${userRecord.uid} (${normalizedEmail})`,
  );
}

async function seed() {
  if (!SEED_ADMIN_FIREBASE_ONLY) {
    await seedMongoAdmin();
  } else {
    console.log("⏭️  Skipping Mongo seed (SEED_ADMIN_FIREBASE_ONLY=true)");
  }

  if (SEED_ADMIN_SYNC_FIREBASE) {
    await seedFirebaseAdmin();
  } else {
    console.log("⏭️  Skipping Firebase seed (SEED_ADMIN_SYNC_FIREBASE=false)");
  }

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

seed().catch((err) => {
  console.error("❌ Seed failed:", err);

  if (mongoose.connection.readyState !== 0) {
    void mongoose.disconnect();
  }

  process.exit(1);
});
