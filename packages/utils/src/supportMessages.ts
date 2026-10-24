import type {
  ISupportMessage,
  ISupportThread,
  SupportMessageAuthor,
} from "@repo/types";

const DEFAULT_PREVIEW_LENGTH = 96;

function parseTimestamp(value: string | null | undefined): number {
  if (!value) {
    return Number.NaN;
  }

  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

/**
 * A message is unread when it is strictly newer than the last read marker.
 * A missing/invalid marker means every message from that author is unread.
 */
export function isSupportMessageUnread(
  message: ISupportMessage,
  lastReadAt: string | null | undefined,
): boolean {
  const messageMs = parseTimestamp(message.createdAt);
  if (!Number.isFinite(messageMs)) {
    return false;
  }

  const lastReadMs = parseTimestamp(lastReadAt);
  if (!Number.isFinite(lastReadMs)) {
    return true;
  }

  return messageMs > lastReadMs;
}

export function countUnreadSupportMessages(
  messages: readonly ISupportMessage[],
  author: SupportMessageAuthor,
  lastReadAt: string | null | undefined,
): number {
  let unread = 0;

  for (const message of messages) {
    if (
      message.author === author &&
      isSupportMessageUnread(message, lastReadAt)
    ) {
      unread += 1;
    }
  }

  return unread;
}

export function isSupportThreadUnreadForLearner(
  thread: ISupportThread | null | undefined,
): boolean {
  if (!thread) {
    return false;
  }

  return (
    countUnreadSupportMessages(
      thread.messages,
      "admin",
      thread.learnerLastReadAt,
    ) > 0
  );
}

export function isSupportThreadUnreadForAdmin(
  thread: ISupportThread | null | undefined,
): boolean {
  if (!thread) {
    return false;
  }

  return (
    countUnreadSupportMessages(
      thread.messages,
      "learner",
      thread.adminLastReadAt,
    ) > 0
  );
}

export function getLastSupportMessage(
  messages: readonly ISupportMessage[],
): ISupportMessage | undefined {
  let latest: ISupportMessage | undefined;

  for (const message of messages) {
    if (!latest) {
      latest = message;
      continue;
    }

    if (parseTimestamp(message.createdAt) >= parseTimestamp(latest.createdAt)) {
      latest = message;
    }
  }

  return latest;
}

export function getSupportThreadLastActivityAt(thread: ISupportThread): string {
  return (
    getLastSupportMessage(thread.messages)?.createdAt ??
    thread.updatedAt ??
    thread.createdAt
  );
}

export function formatSupportMessagePreview(
  body: string,
  maxLength = DEFAULT_PREVIEW_LENGTH,
): string {
  const normalized = body.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}
