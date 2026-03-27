type ContentWorkflowGuideProps = {
  title?: string;
  steps: string[];
};

export function ContentWorkflowGuide({
  title = "Efficient Workflow",
  steps,
}: ContentWorkflowGuideProps) {
  if (steps.length === 0) return null;

  return (
    <div className="rounded-md border border-border/50 bg-muted/20 p-3">
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      <ul className="mt-2 list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ul>
    </div>
  );
}
