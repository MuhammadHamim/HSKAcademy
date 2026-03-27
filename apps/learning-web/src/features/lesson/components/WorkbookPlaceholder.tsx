type WorkbookPlaceholderProps = {
  title: string;
};

export function WorkbookPlaceholder({ title }: WorkbookPlaceholderProps) {
  return (
    <div
      className="card"
      style={{ textAlign: "center", padding: "2.4rem 1rem" }}
    >
      <h3 style={{ marginBottom: "0.6rem" }}>{title}</h3>
      <p style={{ margin: 0, color: "var(--muted)" }}>
        This workbook module is intentionally scaffolded and will be implemented
        in a future phase.
      </p>
    </div>
  );
}
