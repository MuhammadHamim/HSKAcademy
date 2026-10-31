import type { SynthesizeAudioOptions } from "@repo/queries";
import { synthesizeAdminAudioData } from "@/features/content/services/admin-media-data.service";
import { retryStoryAudioRequest } from "./story-audio-retry";

export async function synthesizeStoryAudioPart(
  options: SynthesizeAudioOptions,
  accessToken: string,
  onRetry?: (attempt: number) => void,
) {
  return retryStoryAudioRequest(
    () => synthesizeAdminAudioData(options, accessToken),
    onRetry,
  );
}
