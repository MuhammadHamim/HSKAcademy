import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type PasteFormatModalProps = {
  title: string;
  description: string;
  formatExample: string;
  triggerLabel?: string;
};

export function PasteFormatModal({
  title,
  description,
  formatExample,
  triggerLabel = "View Paste Format",
}: PasteFormatModalProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="admin-button h-8 px-3 text-xs">
          {triggerLabel}
        </button>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="mt-4 rounded-md border border-border/60 bg-muted/20 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Supported Format
          </p>
          <pre className="custom-scrollbar mt-2 max-h-[52vh] overflow-y-auto whitespace-pre-wrap text-xs text-muted-foreground">
            {formatExample}
          </pre>
        </div>
      </DialogContent>
    </Dialog>
  );
}
