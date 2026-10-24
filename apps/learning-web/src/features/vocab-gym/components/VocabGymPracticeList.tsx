import { useState } from "react";
import { Check, CheckCircle2, Pencil, PlayCircle, Trash2, X } from "lucide-react";
import type { ID, IVocabGymPracticeConfig } from "@repo/types";

type VocabGymPracticeListProps = {
  practices: IVocabGymPracticeConfig[];
  activePracticeId?: ID | null;
  busy?: boolean;
  onStart: (practiceId: ID) => void;
  onDelete: (practiceId: ID) => Promise<void>;
  onRename: (practiceId: ID, name: string) => Promise<boolean>;
};

function resolveLessonScopeLabel(practice: IVocabGymPracticeConfig): string {
  if (practice.lessonSelectionMode === "single") {
    return "Single lesson";
  }

  if (practice.lessonSelectionMode === "multiple") {
    return `${practice.lessonIds.length} lessons`;
  }

  if (practice.lessonSelectionMode === "range") {
    return "Lesson range";
  }

  return "All lessons";
}

function resolveDirectionLabel(direction: string): string {
  if (direction === "en-zh") {
    return "EN -> ZH";
  }

  if (direction === "pinyin-zh") {
    return "Pinyin -> ZH";
  }

  return "ZH -> EN";
}

function formatCompletedAt(value?: string | null): string {
  const raw = value?.trim() ?? "";
  if (!raw) {
    return "";
  }

  const parsed = new Date(raw);
  if (!Number.isFinite(parsed.getTime())) {
    return "";
  }

  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function VocabGymPracticeList({
  practices,
  activePracticeId = null,
  busy = false,
  onStart,
  onDelete,
  onRename,
}: VocabGymPracticeListProps) {
  const [editingPracticeId, setEditingPracticeId] = useState<ID | null>(null);
  const [draftName, setDraftName] = useState("");

  const renderPracticeTitle = (practice: IVocabGymPracticeConfig) => {
    if (editingPracticeId !== practice.id) {
      return (
        <div className="flex items-center gap-1.5">
          <p className="text-sm font-semibold text-foreground">{practice.name}</p>
          <button
            type="button"
            onClick={() => {
              setDraftName(practice.name);
              setEditingPracticeId(practice.id);
            }}
            disabled={busy}
            aria-label={`Edit title for ${practice.name}`}
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Pencil size={13} aria-hidden />
          </button>
        </div>
      );
    }

    return (
      <form
        className="flex flex-wrap items-center gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          void onRename(practice.id, draftName).then((saved) => {
            if (saved) setEditingPracticeId(null);
          });
        }}
      >
        <input
          autoFocus
          value={draftName}
          maxLength={80}
          aria-label="Practice title"
          onChange={(event) => setDraftName(event.target.value)}
          className="h-8 w-56 max-w-full rounded-md border border-input bg-background px-2 text-sm font-semibold text-foreground outline-none focus:ring-2 focus:ring-ring"
        />
        <button
          type="submit"
          disabled={busy || !draftName.trim()}
          aria-label="Save practice title"
          className="inline-flex size-8 items-center justify-center rounded-md border border-primary bg-primary text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Check size={14} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => setEditingPracticeId(null)}
          disabled={busy}
          aria-label="Cancel title edit"
          className="inline-flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground disabled:opacity-60"
        >
          <X size={14} aria-hidden />
        </button>
      </form>
    );
  };

  if (practices.length < 1) {
    return (
      <div className="rounded-md border border-dashed border-border bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
        No saved practice yet. Create one to start a custom flashcard run.
      </div>
    );
  }

  const inProgressPractices = practices.filter((practice) => {
    return !practice.completedAt?.trim();
  });

  const completedPractices = practices.filter((practice) => {
    return Boolean(practice.completedAt?.trim());
  });

  return (
    <div className="grid gap-2">
      {inProgressPractices.length > 0 ? (
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          In Progress ({inProgressPractices.length})
        </p>
      ) : null}

      {inProgressPractices.length < 1 ? (
        <p className="rounded-md border border-dashed border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
          No active practice right now.
        </p>
      ) : null}

      {inProgressPractices.map((practice) => {
        const isActive = activePracticeId === practice.id;
        const isCompleted = Boolean(practice.completedAt?.trim());
        const completedLabel = formatCompletedAt(practice.completedAt);

        return (
          <article
            key={practice.id}
            className={[
              "rounded-md border bg-card p-3",
              isActive
                ? "border-primary/40 shadow-sm"
                : isCompleted
                  ? "border-emerald-400/40 bg-emerald-500/5"
                  : "border-border",
            ].join(" ")}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                {renderPracticeTitle(practice)}
                <p className="mt-1 text-xs text-muted-foreground">
                  {practice.targetCount} words · {practice.courseIds.length}{" "}
                  course
                  {practice.courseIds.length === 1 ? "" : "s"} ·{" "}
                  {resolveLessonScopeLabel(practice)}
                </p>

                {isCompleted ? (
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                    <CheckCircle2 size={12} aria-hidden />
                    Completed{completedLabel ? ` · ${completedLabel}` : ""}
                  </p>
                ) : null}
              </div>

              <span className="inline-flex h-7 items-center rounded-md border border-border bg-muted/30 px-2 text-[11px] font-semibold text-muted-foreground">
                {resolveDirectionLabel(practice.direction)}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onStart(practice.id);
                }}
                disabled={busy}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-primary bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <PlayCircle size={13} aria-hidden />
                {isCompleted ? "Restart" : isActive ? "Open" : "Start"}
              </button>

              <button
                type="button"
                onClick={() => {
                  void onDelete(practice.id);
                }}
                disabled={busy}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-destructive/30 bg-destructive/10 px-3 text-xs font-semibold text-destructive transition hover:bg-destructive/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Trash2 size={13} aria-hidden />
                Delete
              </button>
            </div>
          </article>
        );
      })}

      {completedPractices.length > 0 ? (
        <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Completed ({completedPractices.length})
        </p>
      ) : null}

      {completedPractices.map((practice) => {
        const isActive = activePracticeId === practice.id;
        const isCompleted = Boolean(practice.completedAt?.trim());
        const completedLabel = formatCompletedAt(practice.completedAt);

        return (
          <article
            key={practice.id}
            className={[
              "rounded-md border bg-card p-3",
              isActive
                ? "border-primary/40 shadow-sm"
                : isCompleted
                  ? "border-emerald-400/40 bg-emerald-500/5"
                  : "border-border",
            ].join(" ")}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                {renderPracticeTitle(practice)}
                <p className="mt-1 text-xs text-muted-foreground">
                  {practice.targetCount} words · {practice.courseIds.length}{" "}
                  course
                  {practice.courseIds.length === 1 ? "" : "s"} ·{" "}
                  {resolveLessonScopeLabel(practice)}
                </p>

                {isCompleted ? (
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                    <CheckCircle2 size={12} aria-hidden />
                    Completed{completedLabel ? ` · ${completedLabel}` : ""}
                  </p>
                ) : null}
              </div>

              <span className="inline-flex h-7 items-center rounded-md border border-border bg-muted/30 px-2 text-[11px] font-semibold text-muted-foreground">
                {resolveDirectionLabel(practice.direction)}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onStart(practice.id);
                }}
                disabled={busy}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-primary bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <PlayCircle size={13} aria-hidden />
                {isCompleted ? "Restart" : isActive ? "Open" : "Start"}
              </button>

              <button
                type="button"
                onClick={() => {
                  void onDelete(practice.id);
                }}
                disabled={busy}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-destructive/30 bg-destructive/10 px-3 text-xs font-semibold text-destructive transition hover:bg-destructive/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Trash2 size={13} aria-hidden />
                Delete
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
