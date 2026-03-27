import { singleton } from "tsyringe";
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
import { IUploadMediaResponse } from "./media.interface.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

@singleton()
@Controller("/api/v1/media")
export class MediaController {
  @Post("/upload", [requireAuth, requireAdmin, upload.single("file")])
  async uploadFile(req: Request, res: Response) {
    if (!req.file) throw new AppError(400, "No file uploaded");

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

    // Upload buffer to Cloudinary
    const result = await new Promise<{ public_id: string; secure_url: string }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            resource_type: "auto",
            folder: "hsk-academy",
            quality: "auto",
            format: "mp3",
          },
          (error, res) => {
            if (error || !res)
              return reject(error ?? new Error("Upload failed"));
            resolve({ public_id: res.public_id, secure_url: res.secure_url });
          },
        );
        stream.end(req.file!.buffer);
      },
    );

    const responsePayload: IUploadMediaResponse = {
      publicId: result.public_id,
      url: result.secure_url,
    };

    sendResponse(res, {
      statusCode: 200,
      message: "File uploaded successfully",
      data: responsePayload,
    });
  }
}
