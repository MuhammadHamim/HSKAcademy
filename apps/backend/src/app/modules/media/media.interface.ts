export type UploadMediaType = "image" | "audio";

export interface IUploadMediaResponse {
  publicId: string;
  url: string;
  mediaType: UploadMediaType;
  folder: string;
  format?: string;
  bytes: number;
}
