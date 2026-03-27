type WorkbookPlaceholderProps = {
  title: string;
};

export function WorkbookPlaceholder({ title }: WorkbookPlaceholderProps) {
  return (
    <div className="card workbook-placeholder">
      <h3 className="section-title">{title}</h3>
      <p className="course-page-copy">
        This workbook module is intentionally scaffolded and will be implemented
        in a future phase.
      </p>
    </div>
  );
}
