import type { ISupportMessage, ISupportThread } from "@repo/types";

const EPOCH_ISO = "1970-01-01T00:00:00.000Z";

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeDate(value: unknown): string {
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? "" : new Date(parsed).toISOString();
  }

  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    const date = value.toDate();
    if (date instanceof Date && !Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }

  return "";
}

function normalizeMessages(
  value: unknown,
  threadId: string,
): ISupportMessage[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .flatMap((entry, index): ISupportMessage[] => {
      if (!entry || typeof entry !== "object") {
        return [];
      }

      const message = entry as Record<string, unknown>;
      const body = normalizeString(message.body);
      if (!body) {
        return [];
      }

      const author = message.author === "admin" ? "admin" : "learner";

      return [
        {
          id: normalizeString(message.id) || `${threadId}:message:${index}`,
          author,
          authorName:
            normalizeString(message.authorName) ||
            (author === "admin" ? "Support team" : "Learner"),
          body,
          createdAt: normalizeDate(message.createdAt) || EPOCH_ISO,
        },
      ];
    })
    .sort(
      (left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt),
    );
}

/**
 * Maps a raw Firestore support-thread document into the shared type.
 * Returns null when the document cannot identify its learner owner.
 */
export function normalizeSupportThread(
  threadId: string,
  data: Record<string, unknown>,
): ISupportThread | null {
  const user = normalizeString(data.user);
  const userName = normalizeString(data.userName);
  const userEmail = normalizeString(data.userEmail).toLowerCase();

  if (!threadId || !user || !userName || !userEmail) {
    return null;
  }

  const learnerLastReadAt = normalizeDate(data.learnerLastReadAt);
  const adminLastReadAt = normalizeDate(data.adminLastReadAt);
  const lastAdminMessageAt = normalizeDate(data.lastAdminMessageAt);
  const lastLearnerMessageAt = normalizeDate(data.lastLearnerMessageAt);

  return {
    _id: threadId,
    user,
    userName,
    userEmail,
    messages: normalizeMessages(data.messages, threadId),
    replyEnabled: data.replyEnabled === true,
    ...(learnerLastReadAt ? { learnerLastReadAt } : {}),
    ...(adminLastReadAt ? { adminLastReadAt } : {}),
    ...(lastAdminMessageAt ? { lastAdminMessageAt } : {}),
    ...(lastLearnerMessageAt ? { lastLearnerMessageAt } : {}),
    createdAt: normalizeDate(data.createdAt) || EPOCH_ISO,
    updatedAt: normalizeDate(data.updatedAt) || EPOCH_ISO,
  };
}
