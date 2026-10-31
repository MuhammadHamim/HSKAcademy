export function normalizeApiBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (!trimmed) {
    throw new Error(
      "API base URL cannot be empty. Please provide a valid APP_API_URL (or legacy VITE_API_URL) environment variable.",
    );
  }

  // hskbackend.vercel.app is protected by Vercel SSO and redirects OPTIONS.
  // Use a same-origin Vercel proxy in hosted apps to avoid browser preflights.
  const isProtectedBackendAlias =
    /^https:\/\/hskbackend\.vercel\.app(?=\/|$)/i.test(trimmed);
  const isLocalFrontend =
    typeof window !== "undefined" &&
    ["localhost", "127.0.0.1"].includes(window.location.hostname);
  const publicBaseUrl = isProtectedBackendAlias
    ? isLocalFrontend
      ? trimmed.replace(
          /^https:\/\/hskbackend\.vercel\.app(?=\/|$)/i,
          "https://hsk-academy-backend.vercel.app",
        )
      : trimmed.replace(
          /^https:\/\/hskbackend\.vercel\.app(?=\/|$)/i,
          "/backend-api",
        )
    : trimmed;

  if (/\/api\/v\d+$/i.test(publicBaseUrl)) {
    return publicBaseUrl;
  }

  return `${publicBaseUrl}/api/v1`;
}
