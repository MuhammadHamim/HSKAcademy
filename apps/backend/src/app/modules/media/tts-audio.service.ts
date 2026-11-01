import { randomBytes } from "crypto";
import path from "path";
import { injectable } from "tsyringe";
import { v2 as cloudinary } from "cloudinary";
import { Communicate } from "edge-tts-universal";
import config from "@/app/config/index.js";
import AppError from "@/lib/errors/AppError.js";
import {
  getErrorMessage,
  getErrorStatusCode,
} from "@/lib/utils/errorMessage.js";
import type { IUploadMediaResponse } from "./media.interface.js";

const HSK_ACADEMY_ROOT_FOLDER = "HSKAcademy";
const AUDIO_FOLDER = `${HSK_ACADEMY_ROOT_FOLDER}/audio`;
const AUDIO_TARGET_BIT_RATE = "96k";
const TTS_DEFAULT_SOURCE = "admin-panel";
const TTS_DEFAULT_PURPOSE = "generated-tts";
const PROSODY_RATE_VOLUME_PATTERN = /^[+-]\d+(\.\d+)?%$/;
const PROSODY_PITCH_PATTERN = /^[+-]\d+(\.\d+)?Hz$/i;
const TTS_RETRY_DELAY_MS = 750;

type CloudinaryResourceType = "image" | "video" | "raw";

type CloudinaryResourceSnapshot = {
  publicId: string;
  secureUrl: string;
  bytes: number;
  format?: string;
  resourceType: CloudinaryResourceType;
};

type EnsureAudioCache = Map<string, CloudinaryResourceSnapshot | null>;

type EnsureAudioAction =
  | "reused-existing-url"
  | "reused-public-id"
  | "generated";

type EnsureAudioParams = {
  text: string;
  existingAudioUrl?: string;
  expectedPublicId: string;
  forceRegenerate?: boolean;
  source?: string;
  purpose?: string;
  voice?: string;
  rate?: string;
  volume?: string;
  pitch?: string;
  tags?: string[];
  cache?: EnsureAudioCache;
};

type EnsureAudioResult = {
  action: EnsureAudioAction;
  response: IUploadMediaResponse;
};

type SynthesizeAudioParams = {
  text: string;
  source?: string;
  purpose?: string;
  voice?: string;
  rate?: string;
  volume?: string;
  pitch?: string;
  tags?: string[];
  publicId?: string;
  overwrite?: boolean;
};

type DeleteUploadedAudioByUrlResult =
  | "deleted"
  | "not-found"
  | "not-cloudinary";

type FindUploadedAudioByFileNameParams = {
  originalFileName: string;
  source?: string;
  purpose?: string;
  scopeKey?: string;
};

let cloudinaryConfigured = false;
let cloudinaryAdminApiUnavailable = false;

function configureCloudinary(): void {
  if (cloudinaryConfigured) {
    return;
  }

  if (
    !config.cloudinary.cloudName ||
    !config.cloudinary.apiKey ||
    !config.cloudinary.apiSecret
  ) {
    throw new AppError(503, "Cloudinary is not configured on this server");
  }

  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
  });

  cloudinaryConfigured = true;
}

function sanitizeNamePart(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function toNonEmptyTrimmedString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseProsodyValue(params: {
  value: unknown;
  fieldName: string;
  pattern: RegExp;
}): string | undefined {
  const normalized = toNonEmptyTrimmedString(params.value);
  if (!normalized) {
    return undefined;
  }

  if (!params.pattern.test(normalized)) {
    throw new AppError(
      400,
      `${params.fieldName} has invalid format. Example: +10% or -2Hz`,
    );
  }

  return normalized;
}

function splitTextForSynthesis(text: string, maxLength: number): string[] {
  const chunks: string[] = [];
  let pending = "";

  const pushPending = () => {
    const chunk = pending.trim();
    if (chunk) chunks.push(chunk);
    pending = "";
  };

  for (const sentence of text.split(/(?<=[。！？!?；;])|\n+/u)) {
    const part = sentence.trim();
    if (!part) continue;

    const partLength = Array.from(part).length;
    if (partLength > maxLength) {
      pushPending();
      const characters = Array.from(part);
      for (let offset = 0; offset < characters.length; offset += maxLength) {
        chunks.push(characters.slice(offset, offset + maxLength).join(""));
      }
      continue;
    }

    if (Array.from(pending).length + partLength > maxLength) {
      pushPending();
    }
    pending += part;
  }

  pushPending();
  return chunks;
}

function buildRandomPublicId(params: {
  source?: string;
  purpose?: string;
  originalFileName: string;
}): string {
  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomSuffix = randomBytes(3).toString("hex");
  const baseName =
    sanitizeNamePart(path.parse(params.originalFileName).name) || "audio";
  const source = sanitizeNamePart(params.source ?? "");
  const purpose = sanitizeNamePart(params.purpose ?? "");

  return [source, purpose, `${dateStamp}-${baseName}-${randomSuffix}`]
    .filter(Boolean)
    .join("_");
}

function toResponseFromSnapshot(
  snapshot: CloudinaryResourceSnapshot,
): IUploadMediaResponse {
  const folderParts = snapshot.publicId.split("/");
  folderParts.pop();

  return {
    publicId: snapshot.publicId,
    url: snapshot.secureUrl,
    mediaType: "audio",
    folder: folderParts.join("/"),
    format: snapshot.format,
    bytes: snapshot.bytes,
  };
}

function isCloudinaryNotFoundError(error: unknown): boolean {
  if (getErrorStatusCode(error) === 404) {
    return true;
  }

  return getErrorMessage(error, "").toLowerCase().includes("not found");
}

function isCloudinaryConflictError(error: unknown): boolean {
  if (getErrorStatusCode(error) === 409) {
    return true;
  }

  const message = getErrorMessage(error, "").toLowerCase();
  return message.includes("already exists") || message.includes("conflict");
}

function isCloudinaryAdminApiPermissionError(error: unknown): boolean {
  const statusCode = getErrorStatusCode(error);
  if (statusCode === 401 || statusCode === 403) {
    return true;
  }

  const message = getErrorMessage(error, "").toLowerCase();
  return (
    message.includes("must supply api key") ||
    message.includes("unauthorized") ||
    message.includes("not authorized") ||
    message.includes("forbidden") ||
    message.includes("admin api")
  );
}

function toCloudinaryServiceError(
  error: unknown,
  fallbackMessage: string,
): Error {
  if (error instanceof Error) {
    return error;
  }

  const message = getErrorMessage(error, fallbackMessage);
  const statusCode = getErrorStatusCode(error);
  if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 600) {
    return new AppError(statusCode, message);
  }

  return new AppError(502, message);
}

function buildCloudinaryUploadUrl(params: {
  resourceType: CloudinaryResourceType;
  publicId: string;
  format?: string;
}): string | null {
  const cloudName = toNonEmptyTrimmedString(config.cloudinary.cloudName);
  const normalizedPublicId = params.publicId.trim().replace(/^\/+|\/+$/g, "");
  if (!cloudName || !normalizedPublicId) {
    return null;
  }

  const encodedPublicId = normalizedPublicId
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const normalizedFormat = toNonEmptyTrimmedString(params.format);

  return `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/${params.resourceType}/upload/${encodedPublicId}${normalizedFormat ? `.${normalizedFormat}` : ""}`;
}

function inferCloudinaryResourceSnapshot(params: {
  resourceType: CloudinaryResourceType;
  publicId: string;
  format?: string;
}): CloudinaryResourceSnapshot | null {
  const secureUrl = buildCloudinaryUploadUrl(params);
  if (!secureUrl) {
    return null;
  }

  return {
    publicId: params.publicId,
    secureUrl,
    bytes: 0,
    format: params.format,
    resourceType: params.resourceType,
  };
}

function extractCloudinaryRefFromUrl(url: string): {
  resourceType: CloudinaryResourceType;
  publicId: string;
} | null {
  const normalized = url.trim();
  if (!normalized) {
    return null;
  }

  let parsedUrl: URL;

  try {
    parsedUrl = new URL(normalized);
  } catch {
    return null;
  }

  if (!parsedUrl.hostname.endsWith("cloudinary.com")) {
    return null;
  }

  const segments = parsedUrl.pathname
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (segments.length < 4) {
    return null;
  }

  const cloudNameFromPath = segments[0] ?? "";
  if (
    config.cloudinary.cloudName &&
    cloudNameFromPath !== config.cloudinary.cloudName
  ) {
    return null;
  }

  const resourceType = segments[1];
  if (
    resourceType !== "image" &&
    resourceType !== "video" &&
    resourceType !== "raw"
  ) {
    return null;
  }

  if (segments[2] !== "upload") {
    return null;
  }

  const assetPathSegments = segments.slice(3);
  if (assetPathSegments.length === 0) {
    return null;
  }

  if (/^v\d+$/.test(assetPathSegments[0] ?? "")) {
    assetPathSegments.shift();
  }

  if (assetPathSegments.length === 0) {
    return null;
  }

  const lastSegment = assetPathSegments[assetPathSegments.length - 1] ?? "";
  const extensionIndex = lastSegment.lastIndexOf(".");
  if (extensionIndex > 0) {
    assetPathSegments[assetPathSegments.length - 1] = lastSegment.slice(
      0,
      extensionIndex,
    );
  }

  const publicId = assetPathSegments.join("/");
  if (!publicId) {
    return null;
  }

  return {
    resourceType,
    publicId,
  };
}

@injectable()
export class TtsAudioService {
  async deleteUploadedAudioByUrl(
    url: string,
  ): Promise<DeleteUploadedAudioByUrlResult> {
    const normalizedUrl = toNonEmptyTrimmedString(url);
    if (!normalizedUrl) {
      return "not-cloudinary";
    }

    const cloudinaryRef = extractCloudinaryRefFromUrl(normalizedUrl);
    if (!cloudinaryRef || cloudinaryRef.resourceType !== "video") {
      return "not-cloudinary";
    }

    configureCloudinary();

    try {
      const result = (await cloudinary.uploader.destroy(
        cloudinaryRef.publicId,
        {
          resource_type: "video",
          type: "upload",
          invalidate: true,
        },
      )) as { result?: string };

      const destroyResult = (result.result ?? "").toLowerCase();
      if (destroyResult === "not found") {
        return "not-found";
      }

      return "deleted";
    } catch (error) {
      if (isCloudinaryNotFoundError(error)) {
        return "not-found";
      }

      throw toCloudinaryServiceError(error, "Cloudinary audio deletion failed");
    }
  }

  async findUploadedAudioByFileName(
    params: FindUploadedAudioByFileNameParams,
  ): Promise<IUploadMediaResponse | null> {
    const baseName = sanitizeNamePart(path.parse(params.originalFileName).name);
    if (!baseName) {
      return null;
    }

    const source = sanitizeNamePart(params.source ?? "");
    const purpose = sanitizeNamePart(params.purpose ?? "");
    const scopeKey = sanitizeNamePart(params.scopeKey ?? "");
    const idPrefixParts = [source, purpose, scopeKey].filter(Boolean);

    if (idPrefixParts.length === 0) {
      return null;
    }

    const idPrefix = `${idPrefixParts.join("_")}_`;
    const prefix = `${AUDIO_FOLDER}/${idPrefix}`;

    if (cloudinaryAdminApiUnavailable) {
      return null;
    }

    configureCloudinary();

    let nextCursor: string | undefined;
    let bestMatch: CloudinaryResourceSnapshot | null = null;
    let bestCreatedAtMs = Number.NEGATIVE_INFINITY;
    let page = 0;

    try {
      do {
        const result = (await cloudinary.api.resources({
          resource_type: "video",
          type: "upload",
          prefix,
          max_results: 500,
          ...(nextCursor ? { next_cursor: nextCursor } : {}),
        })) as {
          resources?: Array<{
            public_id: string;
            secure_url: string;
            bytes?: number;
            format?: string;
            resource_type?: string;
            created_at?: string;
          }>;
          next_cursor?: string;
        };

        for (const resource of result.resources ?? []) {
          const publicId = resource.public_id;
          if (!publicId.startsWith(`${AUDIO_FOLDER}/`)) {
            continue;
          }

          const tailSegment = publicId.split("/").pop() ?? "";
          if (!tailSegment.startsWith(idPrefix)) {
            continue;
          }

          const datedSegment = tailSegment.slice(idPrefix.length);
          const matched = datedSegment.match(/^(\d{8})-(.+)-([a-f0-9]{6})$/i);
          if (!matched) {
            continue;
          }

          const detectedBase = matched[2] ?? "";
          if (detectedBase !== baseName) {
            continue;
          }

          const createdAtMs = resource.created_at
            ? Date.parse(resource.created_at)
            : Number.NEGATIVE_INFINITY;
          const normalizedCreatedAt = Number.isFinite(createdAtMs)
            ? createdAtMs
            : Number.NEGATIVE_INFINITY;

          if (normalizedCreatedAt >= bestCreatedAtMs) {
            bestCreatedAtMs = normalizedCreatedAt;
            bestMatch = {
              publicId,
              secureUrl: resource.secure_url,
              bytes: typeof resource.bytes === "number" ? resource.bytes : 0,
              format: resource.format,
              resourceType:
                resource.resource_type === "video" ||
                resource.resource_type === "image" ||
                resource.resource_type === "raw"
                  ? resource.resource_type
                  : "video",
            };
          }
        }

        nextCursor = result.next_cursor;
        page += 1;
      } while (nextCursor && page < 10);
    } catch (error) {
      if (isCloudinaryAdminApiPermissionError(error)) {
        cloudinaryAdminApiUnavailable = true;
        return null;
      }

      throw toCloudinaryServiceError(
        error,
        "Cloudinary uploaded audio lookup failed",
      );
    }

    return bestMatch ? toResponseFromSnapshot(bestMatch) : null;
  }

  private buildCacheKey(
    resourceType: CloudinaryResourceType,
    publicId: string,
  ): string {
    return `${resourceType}:${publicId}`;
  }

  private async getCloudinaryResource(
    publicId: string,
    resourceType: CloudinaryResourceType,
    cache?: EnsureAudioCache,
  ): Promise<CloudinaryResourceSnapshot | null> {
    const cacheKey = this.buildCacheKey(resourceType, publicId);

    if (cache?.has(cacheKey)) {
      return cache.get(cacheKey) ?? null;
    }

    if (cloudinaryAdminApiUnavailable) {
      cache?.set(cacheKey, null);
      return null;
    }

    configureCloudinary();

    try {
      const result = (await cloudinary.api.resource(publicId, {
        resource_type: resourceType,
        type: "upload",
      })) as {
        public_id: string;
        secure_url: string;
        bytes?: number;
        format?: string;
        resource_type?: string;
      };

      const snapshot: CloudinaryResourceSnapshot = {
        publicId: result.public_id,
        secureUrl: result.secure_url,
        bytes: typeof result.bytes === "number" ? result.bytes : 0,
        format: result.format,
        resourceType:
          result.resource_type === "image" ||
          result.resource_type === "raw" ||
          result.resource_type === "video"
            ? result.resource_type
            : resourceType,
      };

      cache?.set(cacheKey, snapshot);
      return snapshot;
    } catch (error) {
      if (isCloudinaryNotFoundError(error)) {
        cache?.set(cacheKey, null);
        return null;
      }

      if (isCloudinaryAdminApiPermissionError(error)) {
        cloudinaryAdminApiUnavailable = true;
        cache?.set(cacheKey, null);
        return null;
      }

      throw toCloudinaryServiceError(error, "Cloudinary lookup failed");
    }
  }

  private async uploadAudioBuffer(params: {
    publicId: string;
    tags: string[];
    buffer: Buffer;
    overwrite?: boolean;
  }): Promise<CloudinaryResourceSnapshot> {
    configureCloudinary();

    const result = await new Promise<{
      public_id: string;
      secure_url: string;
      bytes: number;
      format?: string;
      resource_type?: string;
    }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          resource_type: "video" as const,
          folder: AUDIO_FOLDER,
          public_id: params.publicId,
          unique_filename: false,
          overwrite: Boolean(params.overwrite),
          tags: params.tags,
          format: "mp3",
          audio_codec: "mp3",
          bit_rate: AUDIO_TARGET_BIT_RATE,
        },
        (error, uploadResult) => {
          if (error || !uploadResult) {
            return reject(error ?? new Error("Upload failed"));
          }

          resolve({
            public_id: uploadResult.public_id,
            secure_url: uploadResult.secure_url,
            bytes: uploadResult.bytes,
            format: uploadResult.format,
            resource_type: uploadResult.resource_type,
          });
        },
      );

      stream.end(params.buffer);
    });

    return {
      publicId: result.public_id,
      secureUrl: result.secure_url,
      bytes: result.bytes,
      format: result.format,
      resourceType:
        result.resource_type === "image" ||
        result.resource_type === "raw" ||
        result.resource_type === "video"
          ? result.resource_type
          : "video",
    };
  }

  private async synthesizeAudioBuffer(params: {
    text: string;
    voice?: string;
    rate?: string;
    volume?: string;
    pitch?: string;
  }): Promise<Buffer> {
    const text = params.text.trim();
    if (!text) {
      throw new AppError(400, "text is required");
    }

    const voice =
      toNonEmptyTrimmedString(params.voice) ?? config.tts.defaultVoice;
    const rate = parseProsodyValue({
      value: params.rate,
      fieldName: "rate",
      pattern: PROSODY_RATE_VOLUME_PATTERN,
    });
    const volume = parseProsodyValue({
      value: params.volume,
      fieldName: "volume",
      pattern: PROSODY_RATE_VOLUME_PATTERN,
    });
    const pitch = parseProsodyValue({
      value: params.pitch,
      fieldName: "pitch",
      pattern: PROSODY_PITCH_PATTERN,
    });

    const chunks = splitTextForSynthesis(text, config.tts.maxTextLength);
    const audioBuffers: Buffer[] = [];

    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
      const chunk = chunks[chunkIndex];
      if (!chunk) continue;

      let lastError: unknown;
      for (
        let attempt = 0;
        attempt <= config.tts.synthesisRetries;
        attempt += 1
      ) {
        try {
          const synthesisStartedAt = Date.now();
          console.info("[tts] provider synthesis started", {
            voice,
            textLength: chunk.length,
            chunk: `${chunkIndex + 1}/${chunks.length}`,
            attempt: attempt + 1,
          });
          const communicator = new Communicate(chunk, {
            voice,
            rate,
            volume,
            pitch,
            connectionTimeout: config.tts.connectionTimeoutMs,
          });
          let synthesisTimeout: ReturnType<typeof setTimeout> | undefined;
          const synthesisResult = await Promise.race([
            (async () => {
              const chunks: Buffer[] = [];
              for await (const response of communicator.stream()) {
                if (response.type === "audio" && response.data) {
                  chunks.push(Buffer.from(response.data));
                }
              }
              return Buffer.concat(chunks);
            })(),
            new Promise<never>((_, reject) => {
              synthesisTimeout = setTimeout(
                () =>
                  reject(
                    new Error(
                      `Speech provider timed out after ${config.tts.synthesisTimeoutMs} milliseconds`,
                    ),
                  ),
                config.tts.synthesisTimeoutMs,
              );
            }),
          ]).finally(() => {
            if (synthesisTimeout) clearTimeout(synthesisTimeout);
          });
          const buffer = synthesisResult;

          if (buffer.byteLength === 0) {
            throw new Error("Speech synthesis returned empty audio");
          }

          audioBuffers.push(buffer);
          console.info("[tts] provider synthesis completed", {
            durationMs: Date.now() - synthesisStartedAt,
            chunk: `${chunkIndex + 1}/${chunks.length}`,
          });
          lastError = undefined;
          break;
        } catch (error) {
          lastError = error;
          if (attempt < config.tts.synthesisRetries) {
            await new Promise((resolve) =>
              setTimeout(resolve, TTS_RETRY_DELAY_MS * (attempt + 1)),
            );
          }
        }
      }

      if (lastError) {
        const message = getErrorMessage(lastError, "Unknown synthesis error");
        throw new AppError(
          502,
          `Speech synthesis failed for chunk ${chunkIndex + 1}/${chunks.length}: ${message}`,
        );
      }
    }

    return Buffer.concat(audioBuffers);
  }

  async synthesizeToCloudinary(
    params: SynthesizeAudioParams,
  ): Promise<IUploadMediaResponse> {
    const source = toNonEmptyTrimmedString(params.source) ?? TTS_DEFAULT_SOURCE;
    const purpose =
      toNonEmptyTrimmedString(params.purpose) ?? TTS_DEFAULT_PURPOSE;
    const publicId =
      toNonEmptyTrimmedString(params.publicId) ??
      buildRandomPublicId({
        source,
        purpose,
        originalFileName: `${purpose}.mp3`,
      });

    const defaultTags = [
      "HSKAcademy",
      "audio",
      "tts",
      sanitizeNamePart(source),
      sanitizeNamePart(purpose),
    ].filter(Boolean);
    const tags = (params.tags?.filter(Boolean) ?? defaultTags).map((tag) =>
      sanitizeNamePart(tag),
    );

    const audioBuffer = await this.synthesizeAudioBuffer({
      text: params.text,
      voice: params.voice,
      rate: params.rate,
      volume: params.volume,
      pitch: params.pitch,
    });

    try {
      const uploadStartedAt = Date.now();
      console.info("[tts] Cloudinary upload started", {
        bytes: audioBuffer.byteLength,
      });
      const uploaded = await this.uploadAudioBuffer({
        publicId,
        tags,
        buffer: audioBuffer,
        overwrite: params.overwrite,
      });
      console.info("[tts] Cloudinary upload completed", {
        durationMs: Date.now() - uploadStartedAt,
      });
      return toResponseFromSnapshot(uploaded);
    } catch (error) {
      if (!isCloudinaryConflictError(error)) {
        throw toCloudinaryServiceError(error, "Cloudinary upload failed");
      }

      const expectedFullPublicId = `${AUDIO_FOLDER}/${publicId}`;
      const existing = await this.getCloudinaryResource(
        expectedFullPublicId,
        "video",
      );
      if (existing) {
        return toResponseFromSnapshot(existing);
      }

      const inferred = inferCloudinaryResourceSnapshot({
        resourceType: "video",
        publicId: expectedFullPublicId,
        format: "mp3",
      });
      if (inferred) {
        return toResponseFromSnapshot(inferred);
      }

      throw toCloudinaryServiceError(
        error,
        "Cloudinary upload conflict could not resolve existing resource",
      );
    }
  }

  async ensureAudioForText(
    params: EnsureAudioParams,
  ): Promise<EnsureAudioResult> {
    const expectedPublicId = params.expectedPublicId.trim();
    if (!expectedPublicId) {
      throw new AppError(400, "expectedPublicId is required");
    }

    const forceRegenerate = Boolean(params.forceRegenerate);
    const cache = params.cache;

    if (!forceRegenerate) {
      const existingAudioUrl = toNonEmptyTrimmedString(params.existingAudioUrl);
      if (existingAudioUrl) {
        const existingRef = extractCloudinaryRefFromUrl(existingAudioUrl);
        if (existingRef && existingRef.resourceType === "video") {
          const existingResource = await this.getCloudinaryResource(
            existingRef.publicId,
            "video",
            cache,
          );

          if (existingResource) {
            return {
              action: "reused-existing-url",
              response: toResponseFromSnapshot(existingResource),
            };
          }
        }
      }

      const expectedFullPublicId = `${AUDIO_FOLDER}/${expectedPublicId}`;
      const expectedResource = await this.getCloudinaryResource(
        expectedFullPublicId,
        "video",
        cache,
      );

      if (expectedResource) {
        return {
          action: "reused-public-id",
          response: toResponseFromSnapshot(expectedResource),
        };
      }
    }

    const generated = await this.synthesizeToCloudinary({
      text: params.text,
      source: params.source,
      purpose: params.purpose,
      voice: params.voice,
      rate: params.rate,
      volume: params.volume,
      pitch: params.pitch,
      tags: params.tags,
      publicId: expectedPublicId,
      overwrite: forceRegenerate,
    });

    if (cache) {
      cache.set(this.buildCacheKey("video", generated.publicId), {
        publicId: generated.publicId,
        secureUrl: generated.url,
        bytes: generated.bytes,
        format: generated.format,
        resourceType: "video",
      });
    }

    return {
      action: "generated",
      response: generated,
    };
  }
}
