import type { LearnerActivityContext } from "@repo/types";

declare global {
  interface Window {
    __HSK_API_URL__?: string;
  }
}

function normalizeApiBaseUrl(value: string): string {
  const normalized = value.trim().replace(/\/+$/, "");
  if (!normalized) return "";
  return /\/api\/v\d+$/i.test(normalized) ? normalized : `${normalized}/api/v1`;
}

function resolveActivityApiBaseUrl(): string | null {
  const runtimeUrl =
    typeof window !== "undefined" ? window.__HSK_API_URL__ : undefined;
  const env = import.meta.env as ImportMetaEnv & {
    APP_API_URL?: string;
    VITE_API_URL?: string;
  };
  const configuredUrl = runtimeUrl || env.APP_API_URL || env.VITE_API_URL;

  if (configuredUrl?.trim()) {
    return normalizeApiBaseUrl(configuredUrl);
  }

  if (env.DEV) {
    return "http://localhost:5000/api/v1";
  }

  return null;
}

async function sendActivityRequest(
  path: string,
  token: string,
  payload: {
    sessionId: string;
    context: LearnerActivityContext;
    resume?: boolean;
  },
): Promise<void> {
  const baseUrl = resolveActivityApiBaseUrl();
  if (!baseUrl || !token) return;

  await fetch(`${baseUrl}${path}`, {
    method: "POST",
    keepalive: path.endsWith("/end"),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

export function startLearnerActivity(
  sessionId: string,
  context: LearnerActivityContext,
  token: string,
): Promise<void> {
  return sendActivityRequest("/activity/sessions", token, {
    sessionId,
    context,
  });
}

export function heartbeatLearnerActivity(
  sessionId: string,
  context: LearnerActivityContext,
  token: string,
  resume = false,
): Promise<void> {
  return sendActivityRequest(
    `/activity/sessions/${sessionId}/heartbeat`,
    token,
    {
      sessionId,
      context,
      resume,
    },
  );
}

export function endLearnerActivity(
  sessionId: string,
  context: LearnerActivityContext,
  token: string,
): Promise<void> {
  return sendActivityRequest(`/activity/sessions/${sessionId}/end`, token, {
    sessionId,
    context,
  });
}
