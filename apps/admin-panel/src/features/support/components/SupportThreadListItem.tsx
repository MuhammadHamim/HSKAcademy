import type { ISupportThread } from "@repo/types";
import {
  countUnreadSupportMessages,
  formatSupportMessagePreview,
  getLastSupportMessage,
} from "@repo/utils";
import { formatSupportShortTimestamp } from "../utils/support-format";

type SupportThreadListItemProps = {
  thread: ISupportThread;
  selected: boolean;
  onSelect: () => void;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[1]?.[0] ?? "") : "";
  return `${first}${second}`.toUpperCase() || "L";
}

export function SupportThreadListItem({
  thread,
  selected,
  onSelect,
}: SupportThreadListItemProps) {
  const lastMessage = getLastSupportMessage(thread.messages);
  const unread = countUnreadSupportMessages(
    thread.messages,
    "learner",
    thread.adminLastReadAt,
  );
  const preview = lastMessage
    ? `${lastMessage.author === "admin" ? "You: " : ""}${formatSupportMessagePreview(lastMessage.body)}`
    : "No messages yet";

  return (
    <button
      type="button"
      className={[
        "flex w-full cursor-pointer items-start gap-3 border-l-2 px-3 py-3 text-left transition-colors",
        selected
          ? "border-primary bg-primary/5"
          : "border-transparent hover:bg-muted/40",
      ].join(" ")}
      onClick={onSelect}
    >
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-black text-foreground"
        aria-hidden
      >
        {getInitials(thread.userName)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-bold text-foreground">
            {thread.userName}
          </span>
          <span className="shrink-0 text-[10px] text-muted-foreground">
            {formatSupportShortTimestamp(
              lastMessage?.createdAt ?? thread.updatedAt,
            )}
          </span>
        </span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {thread.userEmail}
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-2">
          <span
            className={[
              "truncate text-xs",
              unread > 0
                ? "font-semibold text-foreground"
                : "text-muted-foreground",
            ].join(" ")}
          >
            {preview}
          </span>
          {unread > 0 ? (
            <span className="grid min-w-5 shrink-0 place-items-center rounded-full bg-red-600 px-1.5 text-[10px] font-black text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}
