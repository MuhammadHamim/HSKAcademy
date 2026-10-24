import { Search } from "lucide-react";
import { AdminCard } from "@/components/admin/PageScaffold";

type SupportMessagesToolbarProps = {
  conversationCount: number;
  unreadThreadCount: number;
  search: string;
  onSearchChange: (value: string) => void;
};

export function SupportMessagesToolbar({
  conversationCount,
  unreadThreadCount,
  search,
  onSearchChange,
}: SupportMessagesToolbarProps) {
  return (
    <AdminCard className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-foreground">Direct messages</h3>
          <p className="text-sm text-muted-foreground">
            Private support conversations started from Users &amp; Admins or
            Learner Activity. New learner replies appear here in realtime.
          </p>
        </div>
        <span className="admin-pill">
          {conversationCount} conversation{conversationCount === 1 ? "" : "s"}
          {unreadThreadCount > 0 ? (
            <span className="ml-2 rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] text-white">
              {unreadThreadCount} new
            </span>
          ) : null}
        </span>
      </div>

      <div className="relative max-w-md">
        <Search
          size={14}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          className="h-10 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search learner or message"
          aria-label="Search direct messages"
        />
      </div>
    </AdminCard>
  );
}
