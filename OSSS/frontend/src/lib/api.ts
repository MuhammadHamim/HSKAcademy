const apiBase = import.meta.env.VITE_API_URL as string | undefined;

export async function apiFetch<T>(path: string, options: RequestInit = {}) {
  const url = apiBase ? `${apiBase}${path}` : path;
  const headers = new Headers(options.headers);
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;

  if (!isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, { ...options, headers });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}
