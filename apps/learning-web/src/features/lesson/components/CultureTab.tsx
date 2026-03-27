import type { CulturePayload } from "@repo/queries";

type CultureTabProps = {
  culture: CulturePayload;
};

export function CultureTab({ culture }: CultureTabProps) {
  const statusLabel =
    culture.status === "ready" ? "AI-generated summary" : "Placeholder summary";

  return (
    <div className="grid gap-3 rounded-md border border-stone-200 bg-white/90 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex rounded-md border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
          AI Cultural Analysis
        </span>
        <span className="inline-flex rounded-md border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
          {statusLabel}
        </span>
      </div>
      <h3 className="text-xl font-black tracking-tight text-stone-900">
        {culture.title || "Coming Soon"}
      </h3>
      <p className="text-sm text-stone-600">{culture.body}</p>
      {culture.generatedAt ? (
        <p className="text-xs text-stone-500">
          Last generated {new Date(culture.generatedAt).toLocaleString()}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {culture.relatedTopics.length > 0
          ? culture.relatedTopics.map((topic) => (
              <span
                key={topic}
                className="inline-flex rounded-md border border-stone-200 bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700"
              >
                {topic}
              </span>
            ))
          : [
              <span
                key="placeholder"
                className="inline-flex rounded-md border border-stone-200 bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700"
              >
                Real AI generation will be integrated in Phase 4
              </span>,
            ]}
      </div>
    </div>
  );
}

