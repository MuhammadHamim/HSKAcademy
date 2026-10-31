export type UploadMediaType = "image" | "audio";

export interface IUploadMediaResponse {
  publicId: string;
  url: string;
  mediaType: UploadMediaType;
  folder: string;
  format?: string;
  bytes: number;
}

export interface ISynthesizeAudioRequest {
  text: string;
  publicId?: string;
  source?: string;
  purpose?: string;
  voice?: string;
  rate?: string;
  volume?: string;
  pitch?: string;
}
