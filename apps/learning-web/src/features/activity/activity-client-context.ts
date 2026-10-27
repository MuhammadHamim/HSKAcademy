import type { LearnerActivityContext } from "@repo/types";

const TABLET_USER_AGENT = /iPad|Tablet|Kindle|Silk|Android(?!.*Mobile)/i;
const MOBILE_USER_AGENT = /iPhone|iPod|Android.*Mobile|Mobile/i;

export function getActivityClientContext(): Pick<
  LearnerActivityContext,
  "clientType" | "deviceCategory"
> {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { clientType: "browser", deviceCategory: "unknown" };
  }

  const userAgent = navigator.userAgent;
  const isInstalledApp =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const deviceCategory = TABLET_USER_AGENT.test(userAgent)
    ? "tablet"
    : MOBILE_USER_AGENT.test(userAgent)
      ? "mobile"
      : "desktop";

  return {
    clientType: isInstalledApp ? "app" : "browser",
    deviceCategory,
  };
}
