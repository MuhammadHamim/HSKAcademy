import { useMemo } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { copyText, toErrorMessage } from "@/features/content/shared/helpers";

type PasteFormatModalProps = {
  title: string;
  description: string;
  formatExample: string;
  triggerLabel?: string;
  aiPromptPrefix?: string;
};

export function PasteFormatModal({
  title,
  description,
  formatExample,
  triggerLabel = "View Paste Format",
  aiPromptPrefix = "Please write this text exactly like the following format:",
}: PasteFormatModalProps) {
  const promptWithFormat = useMemo(
    () => `${aiPromptPrefix}\n\n${formatExample}`,
    [aiPromptPrefix, formatExample],
  );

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

        <div className="mt-4 space-y-2 rounded-md border border-primary/20 bg-primary/5 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
            AI Prompt
          </p>
          <p className="text-xs text-muted-foreground">{aiPromptPrefix}</p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="admin-button h-8 px-3 text-xs"
              onClick={async () => {
                try {
                  await copyText(promptWithFormat);
                  toast.success("Copied", {
                    description: "AI prompt + format copied to clipboard.",
                  });
                } catch (error) {
                  toast.error("Copy failed", {
                    description: toErrorMessage(error),
                  });
                }
              }}
            >
              <Copy size={14} aria-hidden /> Copy Prompt + Format
            </button>
          </div>
        </div>

        <div className="mt-4 rounded-md border border-border/60 bg-muted/20 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Supported Format
            </p>
            <button
              type="button"
              className="admin-button h-8 px-3 text-xs"
              onClick={async () => {
                try {
                  await copyText(formatExample);
                  toast.success("Copied", {
                    description: "Format example copied to clipboard.",
                  });
                } catch (error) {
                  toast.error("Copy failed", {
                    description: toErrorMessage(error),
                  });
                }
              }}
            >
              <Copy size={14} aria-hidden /> Copy Format
            </button>
          </div>
          <pre className="custom-scrollbar mt-2 max-h-[52vh] overflow-y-auto whitespace-pre-wrap text-xs text-muted-foreground">
            {formatExample}
          </pre>
        </div>
      </DialogContent>
    </Dialog>
  );
}
