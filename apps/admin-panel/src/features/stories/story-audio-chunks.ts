export type StoryAudioSegment = {
  index: number;
  text: string;
  url: string;
  durationSeconds: number;
};

const SENTENCE_BOUNDARY = /(?<=[。！？!?；;])|\n+/u;
export const STORY_AUDIO_CHUNK_MAX_LENGTH = 80;

export function splitStoryAudioText(
  text: string,
  maxChunkLength = STORY_AUDIO_CHUNK_MAX_LENGTH,
): string[] {
  const normalized = text.trim();
  if (!normalized) return [];
  if (!Number.isInteger(maxChunkLength) || maxChunkLength < 1) {
    throw new Error("Audio chunk length must be a positive integer.");
  }

  const chunks: string[] = [];
  let pending = "";

  const pushPending = () => {
    const chunk = pending.trim();
    if (chunk) chunks.push(chunk);
    pending = "";
  };

  for (const sentence of normalized.split(SENTENCE_BOUNDARY)) {
    const part = sentence.trim();
    if (!part) continue;

    const characters = Array.from(part);
    if (characters.length > maxChunkLength) {
      pushPending();
      for (let offset = 0; offset < characters.length; offset += maxChunkLength) {
        const chunk = characters.slice(offset, offset + maxChunkLength).join("").trim();
        if (chunk) chunks.push(chunk);
      }
      continue;
    }

    if (Array.from(pending).length + characters.length > maxChunkLength) {
      pushPending();
    }
    pending += part;
  }

  pushPending();
  return chunks;
}
