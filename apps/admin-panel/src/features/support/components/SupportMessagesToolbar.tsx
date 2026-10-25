import { Search } from "lucide-react";

type SupportMessagesToolbarProps = {
  search: string;
  onSearchChange: (value: string) => void;
};

export function SupportMessagesToolbar({
  search,
  onSearchChange,
}: SupportMessagesToolbarProps) {
  return (
    <div className="sticky top-0 z-10 border-b border-border/60 bg-card/95 p-3 backdrop-blur-sm">
      <div className="relative">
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
    </div>
  );
}
