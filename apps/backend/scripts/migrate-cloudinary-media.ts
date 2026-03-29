import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { v2 as cloudinary } from "cloudinary";

type CloudinaryResourceType = "image" | "video" | "raw";
type UploadMediaType = "image" | "audio";

type CloudinaryResourceSummary = {
  public_id: string;
  resource_type: CloudinaryResourceType | string;
  format?: string;
  created_at?: string;
  bytes?: number;
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const HSK_ACADEMY_ROOT_FOLDER = "HSKAcademy";
const IMAGE_FOLDER = `${HSK_ACADEMY_ROOT_FOLDER}/pictures`;
const AUDIO_FOLDER = `${HSK_ACADEMY_ROOT_FOLDER}/audio`;
const DEFAULT_LEGACY_PREFIX = "hsk-academy/";

const EXECUTE =
  process.env.CLOUDINARY_MIGRATION_EXECUTE === "1" ||
  process.argv.includes("--execute") ||
  process.argv.includes("execute");
const LEGACY_PREFIX =
  process.env.CLOUDINARY_MIGRATION_PREFIX ??
  readArg("--prefix") ??
  readArg("prefix") ??
  DEFAULT_LEGACY_PREFIX;
const MAX_ITEMS = Number(
  process.env.CLOUDINARY_MIGRATION_LIMIT ??
    readArg("--limit") ??
    readArg("limit") ??
    readArg("--max") ??
    "0",
);

function readArg(flag: string): string | undefined {
  const directIndex = process.argv.findIndex((value) => value === flag);
  if (directIndex >= 0) {
    const nextValue = process.argv[directIndex + 1];
    return nextValue && !nextValue.startsWith("--") ? nextValue : undefined;
  }

  const inline = process.argv.find((value) => value.startsWith(`${flag}=`));
  if (!inline) return undefined;
  const [, value] = inline.split("=", 2);
  return value;
}

function sanitizeNamePart(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function resolveMediaType(resource: CloudinaryResourceSummary): UploadMediaType | null {
  if (resource.resource_type === "image") return "image";
  if (resource.resource_type === "video" || resource.resource_type === "raw") {
    return "audio";
  }
  return null;
}

function getTargetFolder(mediaType: UploadMediaType): string {
  return mediaType === "image" ? IMAGE_FOLDER : AUDIO_FOLDER;
}

function getDateStamp(value?: string): string {
  if (!value) {
    return new Date().toISOString().slice(0, 10).replace(/-/g, "");
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return new Date().toISOString().slice(0, 10).replace(/-/g, "");
  }

  return parsedDate.toISOString().slice(0, 10).replace(/-/g, "");
}

function buildNewPublicId(
  resource: CloudinaryResourceSummary,
  mediaType: UploadMediaType,
): string {
  const targetFolder = getTargetFolder(mediaType);
  const sourceBase = resource.public_id.split("/").pop() ?? resource.public_id;
  const sanitizedBase = sanitizeNamePart(sourceBase) || mediaType;
  const suffix = randomBytes(3).toString("hex");
  const dateStamp = getDateStamp(resource.created_at);

  return `${targetFolder}/migrated_${dateStamp}_${sanitizedBase}_${suffix}`;
}

async function fetchResourcesByPrefix(
  resourceType: CloudinaryResourceType,
  prefix: string,
  maxItems?: number,
): Promise<CloudinaryResourceSummary[]> {
  const resources: CloudinaryResourceSummary[] = [];
  let nextCursor: string | undefined;

  while (true) {
    const response = (await cloudinary.api.resources({
      resource_type: resourceType,
      type: "upload",
      prefix,
      max_results: 500,
      next_cursor: nextCursor,
    } as never)) as {
      resources?: CloudinaryResourceSummary[];
      next_cursor?: string;
    };

    const currentBatch = response.resources ?? [];
    resources.push(...currentBatch);

    if (maxItems && maxItems > 0 && resources.length >= maxItems) {
      return resources.slice(0, maxItems);
    }

    if (!response.next_cursor) {
      return resources;
    }

    nextCursor = response.next_cursor;
  }
}

async function runMigration(): Promise<void> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Missing Cloudinary credentials. Ensure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are set.",
    );
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });

  console.log("Cloudinary migration starting...");
  console.log(`Legacy prefix: ${LEGACY_PREFIX}`);
  console.log(`Mode: ${EXECUTE ? "EXECUTE" : "DRY RUN"}`);
  if (MAX_ITEMS > 0) {
    console.log(`Max items: ${MAX_ITEMS}`);
  }

  const [images, videos, raw] = await Promise.all([
    fetchResourcesByPrefix("image", LEGACY_PREFIX, MAX_ITEMS),
    fetchResourcesByPrefix("video", LEGACY_PREFIX, MAX_ITEMS),
    fetchResourcesByPrefix("raw", LEGACY_PREFIX, MAX_ITEMS),
  ]);

  const allResources = [...images, ...videos, ...raw];

  if (allResources.length === 0) {
    console.log("No resources found for migration.");
    return;
  }

  const seen = new Set<string>();
  const dedupedResources = allResources.filter((resource) => {
    const key = `${resource.resource_type}:${resource.public_id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  let movedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const resource of dedupedResources) {
    const mediaType = resolveMediaType(resource);
    if (!mediaType) {
      skippedCount += 1;
      console.log(`SKIP unsupported type: ${resource.public_id}`);
      continue;
    }

    const targetFolder = getTargetFolder(mediaType);
    if (resource.public_id.startsWith(`${targetFolder}/`)) {
      skippedCount += 1;
      console.log(`SKIP already migrated: ${resource.public_id}`);
      continue;
    }

    const newPublicId = buildNewPublicId(resource, mediaType);

    if (!EXECUTE) {
      movedCount += 1;
      console.log(`DRY RUN ${resource.public_id} -> ${newPublicId}`);
      continue;
    }

    try {
      await cloudinary.uploader.rename(resource.public_id, newPublicId, {
        resource_type: resource.resource_type,
        type: "upload",
        overwrite: false,
        invalidate: true,
      } as never);

      movedCount += 1;
      console.log(`MOVED ${resource.public_id} -> ${newPublicId}`);
    } catch (error) {
      failedCount += 1;
      const message =
        error instanceof Error ? error.message : "Unknown Cloudinary error";
      console.error(`FAILED ${resource.public_id} -> ${newPublicId}: ${message}`);
    }
  }

  console.log("\nMigration summary");
  console.log(`Processed: ${dedupedResources.length}`);
  console.log(`Moved: ${movedCount}`);
  console.log(`Skipped: ${skippedCount}`);
  console.log(`Failed: ${failedCount}`);

  if (!EXECUTE) {
    console.log("\nDry-run only. Re-run with --execute to apply changes.");
  }
}

runMigration().catch((error) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(`Migration failed: ${message}`);
  process.exit(1);
});
