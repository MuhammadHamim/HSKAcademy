import { copyText } from "./helpers";

type JsonTemplatePreviewProps = {
  title: string;
  template: string;
};

export function JsonTemplatePreview({ title, template }: JsonTemplatePreviewProps) {
  return (
    <div className="admin-subtle-card space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-sm font-semibold text-foreground">{title}</h4>
        <button
          type="button"
          className="admin-button"
          onClick={async () => {
            await copyText(template);
          }}
        >
          Copy Example JSON
        </button>
      </div>
      <pre className="custom-scrollbar max-h-64 overflow-auto rounded-md border border-border/60 bg-background p-3 text-xs leading-5">
        {template}
      </pre>
    </div>
  );
}
