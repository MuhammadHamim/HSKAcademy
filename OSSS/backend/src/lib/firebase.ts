import admin from "firebase-admin";
import fs from "node:fs";
import { env } from "@/config/env";

function readServiceAccount(): admin.ServiceAccount | null {
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
    return JSON.parse(
      env.FIREBASE_SERVICE_ACCOUNT_JSON,
    ) as admin.ServiceAccount;
  }

  if (env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim()) {
    const raw = fs.readFileSync(env.FIREBASE_SERVICE_ACCOUNT_PATH, "utf-8");
    return JSON.parse(raw) as admin.ServiceAccount;
  }

  return null;
}

const serviceAccount = readServiceAccount();

if (!admin.apps.length) {
  if (serviceAccount) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: env.FIREBASE_PROJECT_ID,
    });
  } else {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      projectId: env.FIREBASE_PROJECT_ID,
    });
  }
}

export const firebaseAuth = admin.auth();
