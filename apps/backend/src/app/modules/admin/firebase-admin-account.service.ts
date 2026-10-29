import { injectable } from "tsyringe";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type { UserRecord } from "firebase-admin/auth";
import AppError from "@/lib/errors/AppError.js";
import {
  getFirebaseAdminAuth,
  getFirebaseAdminFirestore,
} from "@/lib/firebase/firebase-admin.js";

const ADMINS_COLLECTION = "admins";
const USERS_COLLECTION = "users";

type AdminStatus = "active" | "inactive";

type ActingAdmin = {
  _id: string;
  email: string;
  name: string;
};

type CreateFirebaseAdminAccountInput = {
  email: string;
  name: string;
  password: string;
  status?: AdminStatus;
};

type UpdateFirebaseAdminAccountInput = {
  email?: string;
  name?: string;
  password?: string;
  status?: AdminStatus;
};

type CreateFirebaseLearnerInput = {
  email: string;
  name: string;
  password: string;
};

type AdminProfileResult = {
  _id: string;
  email: string;
  name: string;
  role: "admin";
  status: AdminStatus;
  createdAt: string;
  updatedAt: string;
};

type FirestoreAdminProfile = {
  email?: unknown;
  name?: unknown;
  status?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeEmail(value: unknown): string {
  return normalizeString(value).toLowerCase();
}

function normalizeStatus(value: unknown): AdminStatus {
  return value === "inactive" ? "inactive" : "active";
}

function isFirebaseAuthError(error: unknown, code: string): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const errorCode = (error as { code?: unknown }).code;
  return errorCode === code;
}

function mapFirebaseAuthError(error: unknown): AppError | null {
  if (!error || typeof error !== "object") {
    return null;
  }

  const code = (error as { code?: unknown }).code;
  if (typeof code !== "string") {
    return null;
  }

  if (code === "auth/email-already-exists") {
    return new AppError(409, "A Firebase Auth user already exists for email.");
  }

  if (code === "auth/user-not-found") {
    return new AppError(404, "Firebase Auth user not found.");
  }

  if (code === "auth/invalid-email") {
    return new AppError(400, "Invalid email address.");
  }

  if (code === "auth/invalid-password" || code === "auth/weak-password") {
    return new AppError(400, "Password does not meet Firebase requirements.");
  }

  if (code === "auth/uid-already-exists") {
    return new AppError(409, "Firebase Auth UID already exists.");
  }

  if (code === "auth/insufficient-permission") {
    return new AppError(
      500,
      "Firebase Admin SDK is missing permission for user management.",
    );
  }

  return null;
}

function normalizeTimestamp(value: unknown, fallbackIso: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  return fallbackIso;
}

function toProfileResult(params: {
  uid: string;
  email: string;
  name: string;
  status: AdminStatus;
  createdAt: unknown;
  updatedAt: unknown;
}): AdminProfileResult {
  const nowIso = new Date().toISOString();

  return {
    _id: params.uid,
    email: normalizeEmail(params.email),
    name: normalizeString(params.name),
    role: "admin",
    status: normalizeStatus(params.status),
    createdAt: normalizeTimestamp(params.createdAt, nowIso),
    updatedAt: normalizeTimestamp(params.updatedAt, nowIso),
  };
}

@injectable()
export class FirebaseAdminAccountService {
  async createLearnerAccount(
    payload: CreateFirebaseLearnerInput,
    actor?: ActingAdmin,
  ) {
    const auth = getFirebaseAdminAuth();
    const firestore = getFirebaseAdminFirestore();
    const email = normalizeEmail(payload.email);
    const name = normalizeString(payload.name);
    const password = payload.password;

    if (!email || !name || !password) {
      throw new AppError(400, "Email, name and password are required.");
    }

    let createdUser: UserRecord | null = null;
    try {
      createdUser = await auth.createUser({
        email,
        password,
        displayName: name,
      });
      await auth.setCustomUserClaims(createdUser.uid, { role: "learner" });
      const now = FieldValue.serverTimestamp();
      await firestore
        .collection(USERS_COLLECTION)
        .doc(createdUser.uid)
        .set({
          email,
          name,
          role: "learner",
          status: "active",
          tokenVersion: 0,
          createdAt: now,
          updatedAt: now,
          createdBy: actor
            ? {
                source: "admin",
                adminId: actor._id,
                name: actor.name,
                email: actor.email,
              }
            : { source: "admin" },
        });

      return {
        _id: createdUser.uid,
        email,
        name,
        role: "learner" as const,
        status: "active" as const,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    } catch (error) {
      if (createdUser) {
        await firestore
          .collection(USERS_COLLECTION)
          .doc(createdUser.uid)
          .delete()
          .catch(() => undefined);
        await auth.deleteUser(createdUser.uid).catch(() => undefined);
      }
      throw mapFirebaseAuthError(error) ?? error;
    }
  }

  async createAdminAccount(
    payload: CreateFirebaseAdminAccountInput,
    actor?: ActingAdmin,
  ): Promise<AdminProfileResult> {
    const auth = getFirebaseAdminAuth();
    const firestore = getFirebaseAdminFirestore();

    const email = normalizeEmail(payload.email);
    const name = normalizeString(payload.name);
    const password = normalizeString(payload.password);
    const status = normalizeStatus(payload.status);

    if (!email || !name || !password) {
      throw new AppError(400, "Email, name and password are required.");
    }

    try {
      await auth.getUserByEmail(email);
      throw new AppError(409, "A Firebase Auth user already exists for email.");
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      if (!isFirebaseAuthError(error, "auth/user-not-found")) {
        throw mapFirebaseAuthError(error) ?? error;
      }
    }

    let createdUser: UserRecord | null = null;

    try {
      createdUser = await auth.createUser({
        email,
        password,
        displayName: name,
        disabled: status === "inactive",
      });

      await auth.setCustomUserClaims(createdUser.uid, {
        role: "admin",
        admin: true,
      });

      const profileRef = firestore
        .collection(ADMINS_COLLECTION)
        .doc(createdUser.uid);
      await profileRef.set({
        email,
        name,
        role: "admin",
        status,
        tokenVersion: 0,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: actor
          ? {
              source: "admin",
              adminId: actor._id,
              name: actor.name,
              email: actor.email,
            }
          : {
              source: "script",
            },
      });

      const snapshot = await profileRef.get();
      const profile = (snapshot.data() ?? {}) as FirestoreAdminProfile;

      return toProfileResult({
        uid: createdUser.uid,
        email,
        name,
        status,
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
      });
    } catch (error) {
      if (createdUser) {
        await auth.deleteUser(createdUser.uid).catch(() => {
          // Best-effort rollback when profile/claim setup fails.
        });
      }

      throw mapFirebaseAuthError(error) ?? error;
    }
  }

  async updateAdminAccount(
    uid: string,
    payload: UpdateFirebaseAdminAccountInput,
  ): Promise<AdminProfileResult> {
    const auth = getFirebaseAdminAuth();
    const firestore = getFirebaseAdminFirestore();

    const normalizedUid = normalizeString(uid);
    if (!normalizedUid) {
      throw new AppError(400, "Admin uid is required.");
    }

    let authUser: UserRecord;
    try {
      authUser = await auth.getUser(normalizedUid);
    } catch (error) {
      if (isFirebaseAuthError(error, "auth/user-not-found")) {
        throw new AppError(404, "Admin account not found in Firebase Auth.");
      }
      throw error;
    }

    const email =
      payload.email !== undefined ? normalizeEmail(payload.email) : undefined;
    const name =
      payload.name !== undefined ? normalizeString(payload.name) : undefined;
    const password =
      payload.password !== undefined
        ? normalizeString(payload.password)
        : undefined;

    if (payload.email !== undefined && !email) {
      throw new AppError(400, "Email cannot be empty.");
    }

    if (payload.name !== undefined && !name) {
      throw new AppError(400, "Name cannot be empty.");
    }

    if (payload.password !== undefined && !password) {
      throw new AppError(400, "Password cannot be empty.");
    }

    const status =
      payload.status !== undefined
        ? normalizeStatus(payload.status)
        : authUser.disabled
          ? "inactive"
          : "active";

    const authUpdates: Record<string, unknown> = {};
    if (email !== undefined) {
      authUpdates.email = email;
    }
    if (name !== undefined) {
      authUpdates.displayName = name;
    }
    if (password !== undefined) {
      authUpdates.password = password;
    }
    if (payload.status !== undefined) {
      authUpdates.disabled = status === "inactive";
    }

    if (Object.keys(authUpdates).length > 0) {
      try {
        authUser = await auth.updateUser(normalizedUid, authUpdates);
      } catch (error) {
        throw mapFirebaseAuthError(error) ?? error;
      }
    }

    try {
      await auth.setCustomUserClaims(normalizedUid, {
        ...(authUser.customClaims ?? {}),
        role: "admin",
        admin: true,
      });
    } catch (error) {
      throw mapFirebaseAuthError(error) ?? error;
    }

    const profileRef = firestore
      .collection(ADMINS_COLLECTION)
      .doc(normalizedUid);
    const existingProfileSnapshot = await profileRef.get();
    const existingProfile = (existingProfileSnapshot.data() ??
      {}) as FirestoreAdminProfile;

    const resolvedEmail = email ?? normalizeEmail(authUser.email);
    const resolvedName = name ?? normalizeString(authUser.displayName ?? "");

    if (!resolvedEmail || !resolvedName) {
      throw new AppError(
        400,
        "Admin profile must include both email and display name.",
      );
    }

    await profileRef.set(
      {
        email: resolvedEmail,
        name: resolvedName,
        role: "admin",
        status,
        tokenVersion: 0,
        createdAt: existingProfileSnapshot.exists
          ? (existingProfile.createdAt ?? FieldValue.serverTimestamp())
          : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    const snapshot = await profileRef.get();
    const profile = (snapshot.data() ?? {}) as FirestoreAdminProfile;

    return toProfileResult({
      uid: normalizedUid,
      email: resolvedEmail,
      name: resolvedName,
      status,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    });
  }

  async deleteAdminAccount(uid: string, actorUid?: string): Promise<null> {
    const auth = getFirebaseAdminAuth();
    const firestore = getFirebaseAdminFirestore();

    const normalizedUid = normalizeString(uid);
    if (!normalizedUid) {
      throw new AppError(400, "Admin uid is required.");
    }

    if (actorUid && normalizeString(actorUid) === normalizedUid) {
      throw new AppError(400, "You cannot delete your own admin account.");
    }

    try {
      await auth.getUser(normalizedUid);
    } catch (error) {
      if (isFirebaseAuthError(error, "auth/user-not-found")) {
        throw new AppError(404, "Admin account not found in Firebase Auth.");
      }
      throw mapFirebaseAuthError(error) ?? error;
    }

    await Promise.all([
      firestore.collection(ADMINS_COLLECTION).doc(normalizedUid).delete(),
      auth.deleteUser(normalizedUid).catch((error) => {
        throw mapFirebaseAuthError(error) ?? error;
      }),
    ]);

    return null;
  }
}
