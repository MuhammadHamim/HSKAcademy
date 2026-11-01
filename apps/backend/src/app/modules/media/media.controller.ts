import { randomBytes } from "crypto";
import path from "path";
import { inject, singleton } from "tsyringe";
import { NextFunction, Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post } from "@/lib/decorator/router.decorator.js";
import {
  requireAuth,
  requireContentManager,
} from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import AppError from "@/lib/errors/AppError.js";
import { v2 as cloudinary } from "cloudinary";
import multer from "multer";
import config from "@/app/config/index.js";
import {
  ISynthesizeAudioRequest,
  IUploadMediaResponse,
} from "./media.interface.js";
import { TtsAudioService } from "./tts-audio.service.js";

const DEFAULT_MAX_UPLOAD_SIZE_BYTES = 20 * 1024 * 1024;
const LESSON_LISTENING_MAX_UPLOAD_SIZE_BYTES = 30 * 1024 * 1024;
const LESSON_LISTENING_UPLOAD_PURPOSE = "lessons-bulk-listening-audio";
const HSK_ACADEMY_ROOT_FOLDER = "HSKAcademy";
const IMAGE_FOLDER = `${HSK_ACADEMY_ROOT_FOLDER}/pictures`;
const AUDIO_FOLDER = `${HSK_ACADEMY_ROOT_FOLDER}/audio`;
const IMAGE_MAX_DIMENSION = 1600;
const AUDIO_TARGET_BIT_RATE = "96k";

const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

const AUDIO_MIME_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/webm",
  "audio/ogg",
  "audio/aac",
  "audio/mp4",
  "audio/x-m4a",
]);

type UploadMediaType = "image" | "audio";

const defaultUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: DEFAULT_MAX_UPLOAD_SIZE_BYTES },
});

const lessonListeningUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LESSON_LISTENING_MAX_UPLOAD_SIZE_BYTES },
});

function normalizeUploadPurpose(input: string): string {
  return input.toLowerCase().trim();
}

function resolveUploadPurposeHint(req: Request): string {
  const queryPurposeRaw = req.query?.purpose;
  if (typeof queryPurposeRaw === "string") {
    return normalizeUploadPurpose(queryPurposeRaw);
  }

  const headerPurposeRaw = req.headers["x-upload-purpose"];
  if (typeof headerPurposeRaw === "string") {
    return normalizeUploadPurpose(headerPurposeRaw);
  }

  if (Array.isArray(headerPurposeRaw) && headerPurposeRaw.length > 0) {
    const firstValue = headerPurposeRaw[0];
    return typeof firstValue === "string"
      ? normalizeUploadPurpose(firstValue)
      : "";
  }

  return "";
}

function uploadWithPurposeLimit(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const uploadPurposeHint = resolveUploadPurposeHint(req);
  const uploader =
    uploadPurposeHint === LESSON_LISTENING_UPLOAD_PURPOSE
      ? lessonListeningUpload
      : defaultUpload;

  uploader.single("file")(req, res, next);
}

let cloudinaryConfigured = false;

type CloudinaryUploadResult = {
  public_id: string;
  secure_url: string;
  bytes: number;
  format?: string;
};

function configureCloudinary(): void {
  if (cloudinaryConfigured) return;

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

function inferMediaTypeFromMime(mimeType: string): UploadMediaType | null {
  if (IMAGE_MIME_TYPES.has(mimeType)) return "image";
  if (AUDIO_MIME_TYPES.has(mimeType)) return "audio";
  return null;
}

function buildPublicId(params: {
  mediaType: UploadMediaType;
  originalFileName: string;
  source?: string;
  purpose?: string;
  scopeKey?: string;
}): string {
  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomSuffix = randomBytes(3).toString("hex");
  const baseName =
    sanitizeNamePart(path.parse(params.originalFileName).name) ||
    params.mediaType;
  const source = sanitizeNamePart(params.source ?? "");
  const purpose = sanitizeNamePart(params.purpose ?? "");
  const scopeKey = sanitizeNamePart(params.scopeKey ?? "");

  return [source, purpose, scopeKey, `${dateStamp}-${baseName}-${randomSuffix}`]
    .filter(Boolean)
    .join("_");
}

function buildAudioUploadSignature(params: {
  originalFileName: string;
  source?: string;
  purpose?: string;
  scopeKey?: string;
}) {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = AUDIO_FOLDER;
  const publicId = buildPublicId({
    mediaType: "audio",
    originalFileName: params.originalFileName,
    source: params.source,
    purpose: params.purpose,
    scopeKey: params.scopeKey,
  });
  const tags = [
    "HSKAcademy",
    "audio",
    sanitizeNamePart(params.source ?? ""),
    sanitizeNamePart(params.purpose ?? ""),
    params.scopeKey ? `scope-${sanitizeNamePart(params.scopeKey)}` : "",
  ].filter(Boolean);
  const signatureParams = {
    folder,
    format: "mp3",
    public_id: publicId,
    tags: tags.join(","),
    timestamp,
  };

  return {
    ...signatureParams,
    signature: cloudinary.utils.api_sign_request(
      signatureParams,
      config.cloudinary.apiSecret ?? "",
    ),
    apiKey: config.cloudinary.apiKey,
    cloudName: config.cloudinary.cloudName,
    resourceType: "video" as const,
  };
}

function getUploadOptions(params: {
  mediaType: UploadMediaType;
  folder: string;
  publicId: string;
  tags: string[];
}) {
  if (params.mediaType === "image") {
    return {
      resource_type: "image" as const,
      folder: params.folder,
      public_id: params.publicId,
      unique_filename: false,
      overwrite: false,
      tags: params.tags,
      transformation: [
        {
          width: IMAGE_MAX_DIMENSION,
          height: IMAGE_MAX_DIMENSION,
          crop: "limit",
          quality: "auto:eco",
          fetch_format: "auto",
        },
      ],
    };
  }

  return {
    resource_type: "video" as const,
    folder: params.folder,
    public_id: params.publicId,
    unique_filename: false,
    overwrite: false,
    tags: params.tags,
    format: "mp3",
    audio_codec: "mp3",
    bit_rate: AUDIO_TARGET_BIT_RATE,
  };
}

async function uploadBufferToCloudinary(params: {
  mediaType: UploadMediaType;
  folder: string;
  publicId: string;
  tags: string[];
  buffer: Buffer;
}): Promise<CloudinaryUploadResult> {
  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      getUploadOptions({
        mediaType: params.mediaType,
        folder: params.folder,
        publicId: params.publicId,
        tags: params.tags,
      }),
      (error, uploadResult) => {
        if (error || !uploadResult) {
          return reject(error ?? new Error("Upload failed"));
        }

        resolve({
          public_id: uploadResult.public_id,
          secure_url: uploadResult.secure_url,
          bytes: uploadResult.bytes,
          format: uploadResult.format,
        });
      },
    );

    stream.end(params.buffer);
  });
}

function buildMediaResponsePayload(params: {
  result: CloudinaryUploadResult;
  mediaType: UploadMediaType;
  folder: string;
}): IUploadMediaResponse {
  return {
    publicId: params.result.public_id,
    url: params.result.secure_url,
    mediaType: params.mediaType,
    folder: params.folder,
    format: params.result.format,
    bytes: params.result.bytes,
  };
}

@singleton()
@Controller("/api/v1/media")
export class MediaController {
  constructor(
    @inject(TtsAudioService)
    private readonly ttsAudioService: TtsAudioService,
  ) {}

  @Get("/find-uploaded-audio", [requireAuth, requireContentManager])
  async findUploadedAudio(req: Request, res: Response) {
    const fileName =
      typeof req.query?.fileName === "string" ? req.query.fileName : "";
    const source =
      typeof req.query?.source === "string" ? req.query.source : undefined;
    const purpose =
      typeof req.query?.purpose === "string" ? req.query.purpose : undefined;
    const scopeKey =
      typeof req.query?.scopeKey === "string" ? req.query.scopeKey : undefined;

    if (!fileName.trim()) {
      throw new AppError(400, "fileName query is required");
    }

    const foundAudio = await this.ttsAudioService.findUploadedAudioByFileName({
      originalFileName: fileName,
      source,
      purpose,
      scopeKey,
    });

    sendResponse(res, {
      statusCode: 200,
      message: foundAudio
        ? "Existing uploaded audio found"
        : "No existing uploaded audio found",
      data: foundAudio,
    });
  }

  @Post("/upload", [requireAuth, requireContentManager, uploadWithPurposeLimit])
  async uploadFile(req: Request, res: Response) {
    if (!req.file) throw new AppError(400, "No file uploaded");
    const file = req.file;

    const requestedMediaTypeRaw =
      typeof req.body?.mediaType === "string"
        ? req.body.mediaType.toLowerCase().trim()
        : "";

    if (
      requestedMediaTypeRaw &&
      requestedMediaTypeRaw !== "image" &&
      requestedMediaTypeRaw !== "audio"
    ) {
      throw new AppError(400, "mediaType must be either image or audio");
    }

    const requestedMediaType = requestedMediaTypeRaw as UploadMediaType | "";
    const inferredMediaType = inferMediaTypeFromMime(file.mimetype);

    if (!inferredMediaType) {
      throw new AppError(
        400,
        `Unsupported file type: ${file.mimetype}. Allowed: images (${Array.from(IMAGE_MIME_TYPES).join(", ")}) or audio (${Array.from(AUDIO_MIME_TYPES).join(", ")})`,
      );
    }

    if (requestedMediaType && requestedMediaType !== inferredMediaType) {
      throw new AppError(
        400,
        `Provided mediaType (${requestedMediaType}) does not match file type (${file.mimetype})`,
      );
    }

    const mediaType = requestedMediaType || inferredMediaType;
    const folder = mediaType === "image" ? IMAGE_FOLDER : AUDIO_FOLDER;
    const source = typeof req.body?.source === "string" ? req.body.source : "";
    const purpose =
      typeof req.body?.purpose === "string" ? req.body.purpose : "";
    const scopeKey =
      typeof req.body?.scopeKey === "string" ? req.body.scopeKey : "";
    const publicId = buildPublicId({
      mediaType,
      originalFileName: file.originalname,
      source,
      purpose,
      scopeKey,
    });
    const normalizedScopeKey = sanitizeNamePart(scopeKey);
    const tags = [
      "HSKAcademy",
      mediaType,
      sanitizeNamePart(source),
      sanitizeNamePart(purpose),
      normalizedScopeKey ? `scope-${normalizedScopeKey}` : "",
    ].filter(Boolean);

    configureCloudinary();

    const result = await uploadBufferToCloudinary({
      mediaType,
      folder,
      publicId,
      tags,
      buffer: file.buffer,
    });

    const responsePayload = buildMediaResponsePayload({
      result,
      mediaType,
      folder,
    });

    sendResponse(res, {
      statusCode: 200,
      message: "File uploaded successfully",
      data: responsePayload,
    });
  }

  @Post("/announcements/delete", [requireAuth, requireContentManager])
  async deleteAnnouncementImages(req: Request, res: Response) {
    const requestedIds = req.body?.publicIds;
    if (
      !Array.isArray(requestedIds) ||
      requestedIds.length === 0 ||
      requestedIds.length > 50 ||
      requestedIds.some(
        (value) => typeof value !== "string" || value.trim().length === 0 || value.length > 512,
      )
    ) {
      throw new AppError(400, "publicIds must contain between 1 and 50 media IDs");
    }

    configureCloudinary();
    const deletedPublicIds: string[] = [];
    for (const publicId of [...new Set(requestedIds as string[])]) {
      const resource = await cloudinary.api.resource(publicId, {
        resource_type: "image",
      }) as { tags?: unknown[]; resource_type?: string };
      const tags = new Set(
        (resource.tags ?? []).filter((tag): tag is string => typeof tag === "string"),
      );
      const belongsToAnnouncement =
        resource.resource_type === "image" &&
        tags.has("HSKAcademy") &&
        tags.has("image") &&
        tags.has("admin-panel") &&
        tags.has("announcement-body");
      if (!belongsToAnnouncement) {
        throw new AppError(403, "Only announcement images can be deleted here");
      }

      const result = await cloudinary.uploader.destroy(publicId, {
        resource_type: "image",
        invalidate: true,
      });
      if (result.result === "ok") deletedPublicIds.push(publicId);
    }

    sendResponse(res, {
      statusCode: 200,
      message: "Announcement images deleted",
      data: { deletedPublicIds },
    });
  }

  @Post("/audio/delete", [requireAuth, requireContentManager])
  async deleteAudio(req: Request, res: Response) {
    const requestedUrls = req.body?.urls;
    if (
      !Array.isArray(requestedUrls) ||
      requestedUrls.length === 0 ||
      requestedUrls.length > 50 ||
      requestedUrls.some(
        (value) =>
          typeof value !== "string" ||
          value.trim().length === 0 ||
          value.length > 2048,
      )
    ) {
      throw new AppError(400, "urls must contain between 1 and 50 audio URLs");
    }

    const deletedUrls: string[] = [];
    for (const url of [...new Set(requestedUrls as string[])]) {
      const result = await this.ttsAudioService.deleteUploadedAudioByUrl(url);
      if (result === "deleted" || result === "not-found") {
        deletedUrls.push(url);
      }
    }

    sendResponse(res, {
      statusCode: 200,
      message: "Audio deleted",
      data: { deletedUrls },
    });
  }

  @Post("/upload-signature", [requireAuth, requireContentManager])
  async createUploadSignature(req: Request, res: Response) {
    const originalFileName =
      typeof req.body?.originalFileName === "string"
        ? req.body.originalFileName.trim()
        : "";
    if (!originalFileName) {
      throw new AppError(400, "originalFileName is required");
    }

    const purpose =
      typeof req.body?.purpose === "string" ? req.body.purpose.trim() : "";
    if (purpose !== LESSON_LISTENING_UPLOAD_PURPOSE) {
      throw new AppError(400, "Unsupported direct upload purpose");
    }

    configureCloudinary();
    sendResponse(res, {
      statusCode: 200,
      message: "Upload signature created",
      data: buildAudioUploadSignature({
        originalFileName,
        source: typeof req.body?.source === "string" ? req.body.source : "",
        purpose,
        scopeKey:
          typeof req.body?.scopeKey === "string" ? req.body.scopeKey : "",
      }),
    });
  }

  @Post("/synthesize", [requireAuth, requireContentManager])
  async synthesize(req: Request, res: Response) {
    const payload = (req.body ?? {}) as Partial<ISynthesizeAudioRequest>;
    const responsePayload = await this.ttsAudioService.synthesizeToCloudinary({
      text: payload.text ?? "",
      source: payload.source,
      purpose: payload.purpose,
      voice: payload.voice,
      rate: payload.rate,
      volume: payload.volume,
      pitch: payload.pitch,
    });

    sendResponse(res, {
      statusCode: 200,
      message: "Audio synthesized successfully",
      data: responsePayload,
    });
  }
}
