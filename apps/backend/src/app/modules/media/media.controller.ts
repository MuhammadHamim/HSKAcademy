import { randomBytes } from "crypto";
import path from "path";
import { inject, singleton } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Post } from "@/lib/decorator/router.decorator.js";
import {
  requireAuth,
  requireAdmin,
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

const MAX_UPLOAD_SIZE_BYTES = 20 * 1024 * 1024;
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

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
});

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
}): string {
  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomSuffix = randomBytes(3).toString("hex");
  const baseName =
    sanitizeNamePart(path.parse(params.originalFileName).name) ||
    params.mediaType;
  const source = sanitizeNamePart(params.source ?? "");
  const purpose = sanitizeNamePart(params.purpose ?? "");

  return [source, purpose, `${dateStamp}-${baseName}-${randomSuffix}`]
    .filter(Boolean)
    .join("_");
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

  @Post("/upload", [requireAuth, requireAdmin, upload.single("file")])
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
    const publicId = buildPublicId({
      mediaType,
      originalFileName: file.originalname,
      source,
      purpose,
    });
    const tags = [
      "HSKAcademy",
      mediaType,
      sanitizeNamePart(source),
      sanitizeNamePart(purpose),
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

  @Post("/synthesize", [requireAuth, requireAdmin])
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
