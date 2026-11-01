import {
  createDirectMediaUploadSignature,
  deleteAudioMedia,
  deleteAnnouncementMedia,
  findUploadedAudio,
  synthesizeAudio,
  uploadMedia,
  uploadMediaDirect,
  type FindUploadedAudioParams,
  type SynthesizeAudioOptions,
  type UploadMediaOptions,
  type UploadMediaResponse,
} from "@repo/queries";
import { getAdminFirebaseAccessToken } from "@/features/auth/services/firebase-admin-auth.service";
import { recordManagerActivity } from "@/lib/firebase/manager-activity";

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const normalizedToken = normalizeString(token);
  if (!normalizedToken) {
    return null;
  }

  const segments = normalizedToken.split(".");
  if (segments.length < 2) {
    return null;
  }

  const payloadSegmentRaw = segments[1];
  if (!payloadSegmentRaw) {
    return null;
  }

  const payloadSegment = payloadSegmentRaw
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(payloadSegmentRaw.length / 4) * 4, "=");

  if (typeof atob !== "function") {
    return null;
  }

  try {
    const rawPayload = atob(payloadSegment);
    const parsed = JSON.parse(rawPayload) as unknown;

    if (!parsed || typeof parsed !== "object") {
      return null;
    }

    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function isFirebaseIdToken(token: string): boolean {
  const payload = decodeJwtPayload(token);
  if (!payload) {
    return false;
  }

  const issuer = payload.iss;
  if (typeof issuer === "string" && issuer.includes("securetoken.google.com")) {
    return true;
  }

  return typeof payload.firebase === "object" && payload.firebase !== null;
}

function isUnauthorizedError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const response = (error as { response?: { status?: unknown } }).response;
  return response?.status === 401;
}

async function resolveAdminAccessToken(accessToken?: string): Promise<string> {
  const provided = normalizeString(accessToken);
  if (provided) {
    if (isFirebaseIdToken(provided)) {
      return provided;
    }

    // Some admin pages can still hold a legacy JWT in localStorage. For
    // Firebase-protected media endpoints, prefer a live Firebase ID token.
    const firebaseToken = normalizeString(
      await getAdminFirebaseAccessToken().catch(() => ""),
    );

    if (firebaseToken) {
      return firebaseToken;
    }

    return provided;
  }

  return getAdminFirebaseAccessToken();
}

async function withFirebaseTokenRetry<T>(
  accessToken: string | undefined,
  run: (token: string) => Promise<T>,
): Promise<T> {
  const initialToken = await resolveAdminAccessToken(accessToken);

  try {
    return await run(initialToken);
  } catch (error) {
    if (!isUnauthorizedError(error)) {
      throw error;
    }

    const refreshedToken = normalizeString(
      await getAdminFirebaseAccessToken(true).catch(() => ""),
    );

    if (!refreshedToken || refreshedToken === initialToken) {
      throw error;
    }

    return run(refreshedToken);
  }
}

export async function uploadAdminMediaData(
  file: File,
  accessToken?: string,
  options?: UploadMediaOptions,
): Promise<UploadMediaResponse> {
  const result = await withFirebaseTokenRetry(accessToken, (token) =>
    uploadMedia(file, token, options),
  );
  await recordManagerActivity({
    action: "upload",
    resource: "media",
    resourceId: result.publicId,
  });
  return result;
}

export async function deleteAdminAnnouncementMediaData(
  publicIds: string[],
  accessToken?: string,
): Promise<void> {
  for (let offset = 0; offset < publicIds.length; offset += 50) {
    const batch = publicIds.slice(offset, offset + 50);
    const result = await withFirebaseTokenRetry(accessToken, (token) =>
      deleteAnnouncementMedia(batch, token),
    );
    for (const publicId of result.deletedPublicIds) {
      await recordManagerActivity({
        action: "delete",
        resource: "media",
        resourceId: publicId,
      });
    }
  }
}

export async function deleteAdminAudioData(
  urls: string[],
  accessToken?: string,
): Promise<void> {
  const normalizedUrls = [
    ...new Set(urls.map((url) => url.trim()).filter(Boolean)),
  ];
  if (!normalizedUrls.length) return;

  const result = await withFirebaseTokenRetry(accessToken, (token) =>
    deleteAudioMedia(normalizedUrls, token),
  );
  for (const url of result.deletedUrls) {
    await recordManagerActivity({
      action: "delete",
      resource: "audio",
      resourceId: url,
    });
  }
}

export async function uploadAdminLargeListeningAudioData(
  file: File,
  accessToken?: string,
  options?: UploadMediaOptions,
): Promise<UploadMediaResponse> {
  const result = await withFirebaseTokenRetry(accessToken, async (token) => {
    const signature = await createDirectMediaUploadSignature(
      file.name,
      token,
      options,
    );
    return uploadMediaDirect(file, signature);
  });
  await recordManagerActivity({
    action: "upload",
    resource: "media",
    resourceId: result.publicId,
  });
  return result;
}

export async function synthesizeAdminAudioData(
  options: SynthesizeAudioOptions,
  accessToken?: string,
): Promise<UploadMediaResponse> {
  const result = await withFirebaseTokenRetry(accessToken, (token) =>
    synthesizeAudio(options, token),
  );
  await recordManagerActivity({
    action: "upload",
    resource: "audio",
    resourceId: result.publicId,
  });
  return result;
}

export async function findUploadedAdminAudioData(
  params: FindUploadedAudioParams,
  accessToken?: string,
): Promise<UploadMediaResponse | null> {
  return withFirebaseTokenRetry(accessToken, (token) =>
    findUploadedAudio(params, token),
  );
}
