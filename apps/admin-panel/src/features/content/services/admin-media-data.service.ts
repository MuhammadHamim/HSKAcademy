import {
  findUploadedAudio,
  synthesizeAudio,
  uploadMedia,
  type FindUploadedAudioParams,
  type SynthesizeAudioOptions,
  type UploadMediaOptions,
  type UploadMediaResponse,
} from "@repo/queries";
import { getAdminFirebaseAccessToken } from "@/features/auth/services/firebase-admin-auth.service";

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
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

  try {
    return await getAdminFirebaseAccessToken();
  } catch (error) {
    if (provided) {
      return provided;
    }

    throw error;
  }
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
  return withFirebaseTokenRetry(accessToken, (token) =>
    uploadMedia(file, token, options),
  );
}

export async function synthesizeAdminAudioData(
  options: SynthesizeAudioOptions,
  accessToken?: string,
): Promise<UploadMediaResponse> {
  return withFirebaseTokenRetry(accessToken, (token) =>
    synthesizeAudio(options, token),
  );
}

export async function findUploadedAdminAudioData(
  params: FindUploadedAudioParams,
  accessToken?: string,
): Promise<UploadMediaResponse | null> {
  return withFirebaseTokenRetry(accessToken, (token) =>
    findUploadedAudio(params, token),
  );
}
