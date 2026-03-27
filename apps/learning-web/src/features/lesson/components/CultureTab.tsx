import type { CulturePayload } from "@repo/queries";

type CultureTabProps = {
  culture: CulturePayload;
};

export function CultureTab({ culture }: CultureTabProps) {
  const statusLabel =
    culture.status === "ready" ? "AI-generated summary" : "Placeholder summary";

  return (
    <div
      className="card list"
      style={{ background: "linear-gradient(120deg,#fff,#fff1ed 55%,#fdebe3)" }}
    >
      <span className="badge">AI Cultural Analysis</span>
      <span className="badge">{statusLabel}</span>
      <h3 style={{ margin: 0 }}>{culture.title || "Coming Soon"}</h3>
      <p style={{ margin: 0 }}>{culture.body}</p>
      {culture.generatedAt ? (
        <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.85rem" }}>
          Last generated {new Date(culture.generatedAt).toLocaleString()}
        </p>
      ) : null}
      <div className="toolbar">
        {culture.relatedTopics.length > 0
          ? culture.relatedTopics.map((topic) => (
              <span key={topic} className="badge">
                {topic}
              </span>
            ))
          : [
              <span key="placeholder" className="badge">
                Real AI generation will be integrated in Phase 4
              </span>,
            ]}
      </div>
    </div>
  );
}
