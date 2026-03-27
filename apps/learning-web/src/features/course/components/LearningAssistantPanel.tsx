import { Link } from "react-router";

export function LearningAssistantPanel() {
  return (
    <aside className="grid content-start gap-4">
      <div className="grid gap-3 rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">
          Learning Assistant
        </p>
        <strong className="text-base font-extrabold text-stone-900">
          Keep progress steady
        </strong>
        <p className="text-sm text-stone-600">
          Track lesson completion, review weak topics, and repeat audio drills
          in short sessions.
        </p>
        <Link
          className="inline-flex h-10 items-center justify-center rounded-md border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 shadow-sm transition hover:bg-stone-50"
          to="/courses"
        >
          Open Study Queue
        </Link>
      </div>

      <div className="grid gap-3 rounded-md border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-teal-50 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <strong>Today&apos;s Focus</strong>
          <span className="inline-flex rounded-md border border-emerald-300 bg-white px-3 py-1 text-xs font-bold text-emerald-700">
            0/3 Complete
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-md bg-emerald-200"
          aria-hidden
        >
          <span className="block h-full w-[15%] bg-emerald-600" />
        </div>
        <div className="grid gap-1 text-sm text-stone-700">
          <span>Vocabulary review</span>
          <span>Listening repetition</span>
          <span>One writing prompt</span>
        </div>
      </div>
    </aside>
  );
}

