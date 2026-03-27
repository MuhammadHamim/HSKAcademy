export type ImportContentType =
  | "vocabulary"
  | "reading"
  | "grammar"
  | "exercises";

export interface IImportBasePayload {
  schemaVersion: 1;
  courseSlug: string;
  lessonOrder: number;
  contentType: ImportContentType;
  dryRun: boolean;
}

export interface IImportPayload<
  TItem = Record<string, unknown>,
> extends IImportBasePayload {
  items: TItem[];
}

export interface IImportResult {
  inserted: number;
  updated: number;
  skipped: number;
  errors: Array<{ index: number; message: string }>;
}

export interface IExportQuery {
  courseSlug: string;
  lessonOrder: number;
}

export interface IExportPayload<TItem = unknown> {
  schemaVersion: 1;
  courseSlug: string;
  lessonOrder: number;
  contentType: ImportContentType;
  items: TItem[];
}
