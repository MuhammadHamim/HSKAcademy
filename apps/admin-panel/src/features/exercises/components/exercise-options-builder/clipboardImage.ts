import type { ClipboardEvent } from "react";

function resolveImageExtension(mimeType: string): string {
  const [, subtype = "png"] = mimeType.toLowerCase().split("/");
  const normalized = subtype.split("+")[0]?.replace(/[^a-z0-9]/g, "") ?? "";
  return normalized || "png";
}

function withFallbackClipboardName(file: File, index: number): File {
  if (file.name.trim().length > 0) {
    return file;
  }

  const extension = resolveImageExtension(file.type || "image/png");
  const timestamp = Date.now();
  const filename = `clipboard-image-${timestamp}-${index + 1}.${extension}`;

  return new File([file], filename, {
    type: file.type || "image/png",
    lastModified: file.lastModified || timestamp,
  });
}

export function getImageFilesFromClipboard(
  event: ClipboardEvent<HTMLElement>,
): File[] {
  const items = Array.from(event.clipboardData?.items ?? []);

  if (items.length === 0) {
    return [];
  }

  const imageFiles = items
    .filter(
      (item) =>
        item.kind === "file" && item.type.toLowerCase().startsWith("image/"),
    )
    .map((item) => item.getAsFile())
    .filter((file): file is File => file instanceof File);

  return imageFiles.map((file, index) =>
    withFallbackClipboardName(file, index),
  );
}
