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

export async function uploadAdminMediaData(
  file: File,
  accessToken?: string,
  options?: UploadMediaOptions,
): Promise<UploadMediaResponse> {
  const token = await resolveAdminAccessToken(accessToken);
  return uploadMedia(file, token, options);
}

export async function synthesizeAdminAudioData(
  options: SynthesizeAudioOptions,
  accessToken?: string,
): Promise<UploadMediaResponse> {
  const token = await resolveAdminAccessToken(accessToken);
  return synthesizeAudio(options, token);
}

export async function findUploadedAdminAudioData(
  params: FindUploadedAudioParams,
  accessToken?: string,
): Promise<UploadMediaResponse | null> {
  const token = await resolveAdminAccessToken(accessToken);
  return findUploadedAudio(params, token);
}
