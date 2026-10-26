export type UploadedAnnouncementImage = {
  url: string;
  publicId: string;
};

export type AnnouncementImageUploader = (
  file: File,
) => Promise<UploadedAnnouncementImage>;

function getCloudinaryPublicId(src: string): string | null {
  try {
    const url = new URL(src);
    if (!url.hostname.endsWith(".cloudinary.com")) return null;
    const segments = url.pathname.split("/").filter(Boolean);
    const uploadIndex = segments.indexOf("upload");
    if (uploadIndex < 0) return null;
    const assetSegments = segments.slice(uploadIndex + 1);
    const versionIndex = assetSegments.findIndex((segment) => /^v\d+$/.test(segment));
    const pathSegments = versionIndex >= 0
      ? assetSegments.slice(versionIndex + 1)
      : assetSegments;
    if (!pathSegments.length) return null;
    const last = pathSegments[pathSegments.length - 1] ?? "";
    pathSegments[pathSegments.length - 1] = last.replace(/\.[a-z0-9]+$/i, "");
    return decodeURIComponent(pathSegments.join("/")) || null;
  } catch {
    return null;
  }
}

export function getAnnouncementMediaIds(html: string): string[] {
  if (typeof DOMParser === "undefined") return [];
  const document = new DOMParser().parseFromString(html, "text/html");
  const ids = new Set<string>();
  document.querySelectorAll("img[src]").forEach((image) => {
    const mediaId = image.getAttribute("data-media-id")?.trim();
    const publicId = mediaId || getCloudinaryPublicId(image.getAttribute("src") ?? "");
    if (publicId) ids.add(publicId);
  });
  return [...ids];
}

/** Upload local clipboard images only when a post is saved. */
export async function prepareAnnouncementBody(
  html: string,
  pendingImages: Map<string, File>,
  uploadImage: AnnouncementImageUploader,
): Promise<{ body: string }> {
  const document = new DOMParser().parseFromString(html, "text/html");
  const pendingElements = Array.from(document.querySelectorAll("img[src^='blob:']"));

  for (const image of pendingElements) {
    const objectUrl = image.getAttribute("src") ?? "";
    const file = pendingImages.get(objectUrl);
    if (!file) {
      throw new Error("A pasted image is no longer available. Paste it again before saving.");
    }
    const uploaded = await uploadImage(file);
    image.setAttribute("src", uploaded.url);
    image.setAttribute("data-media-id", uploaded.publicId);
  }

  return { body: document.body.innerHTML };
}

export function clearPendingAnnouncementImages(pendingImages: Map<string, File>): void {
  for (const objectUrl of pendingImages.keys()) URL.revokeObjectURL(objectUrl);
  pendingImages.clear();
}
