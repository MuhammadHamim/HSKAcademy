import { useEffect, useState } from "react";
import { Info, MessageSquare, Send } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { sendSupportMessageToLearner } from "../services/firestore-admin-support.service";

export type SupportMessageRecipient = {
  _id: string;
  name: string;
  email: string;
};

type SendMessageDialogProps = {
  recipient: SupportMessageRecipient | null;
  onClose: () => void;
  onSent?: () => void;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "L";
  }

  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[1]?.[0] ?? "") : "";
  return `${first}${second}`.toUpperCase() || "L";
}

export function SendMessageDialog({
  recipient,
  onClose,
  onSent,
}: SendMessageDialogProps) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const open = Boolean(recipient);

  useEffect(() => {
    if (open) {
      setBody("");
      setSending(false);
    }
  }, [open, recipient?._id]);

  async function onSend() {
    if (!recipient || sending) {
      return;
    }

    const message = body.trim();
    if (!message) {
      toast.warning("Write a message", {
        description: "The message cannot be empty.",
      });
      return;
    }

    try {
      setSending(true);
      await sendSupportMessageToLearner({
        userId: recipient._id,
        userName: recipient.name,
        userEmail: recipient.email,
        body: message,
      });

      toast.success("Message sent", {
        description: `${recipient.name} will receive it instantly in the Messages tab.`,
      });
      setBody("");
      onSent?.();
      onClose();
    } catch (error) {
      toast.error("Could not send message", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquare size={18} className="text-primary" aria-hidden />
            Send direct message
          </DialogTitle>
          <DialogDescription>
            This opens a private support conversation. The learner sees it
            instantly as a floating notification and in Feedback → Messages.
          </DialogDescription>
        </DialogHeader>

        {recipient ? (
          <div className="mt-4 flex items-center gap-3 rounded-md border border-border/60 bg-muted/30 p-3">
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-black text-primary"
              aria-hidden
            >
              {getInitials(recipient.name)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-foreground">
                {recipient.name}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {recipient.email}
              </span>
            </span>
          </div>
        ) : null}

        <div className="mt-4">
          <label
            htmlFor="admin-direct-message"
            className="mb-1.5 block text-sm font-semibold text-foreground"
          >
            Message
          </label>
          <textarea
            id="admin-direct-message"
            className="min-h-32 w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
            value={body}
            maxLength={2000}
            disabled={sending}
            onChange={(event) => setBody(event.target.value)}
            placeholder={`Write a message to ${recipient?.name ?? "this learner"}...`}
            autoFocus
          />
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="flex items-start gap-1.5 text-[11px] leading-4 text-muted-foreground">
              <Info size={12} className="mt-0.5 shrink-0" aria-hidden />
              Replies are off by default. Enable them per learner in Feedback →
              Direct Messages.
            </span>
            <span className="shrink-0 text-[11px] text-muted-foreground">
              {body.length}/2000
            </span>
          </div>
        </div>

        <DialogFooter className="mt-5">
          <button
            type="button"
            className="admin-button"
            onClick={onClose}
            disabled={sending}
          >
            Cancel
          </button>
          <button
            type="button"
            className="admin-button admin-button-primary justify-center gap-2"
            onClick={() => void onSend()}
            disabled={sending || !body.trim()}
          >
            <Send size={15} aria-hidden />
            {sending ? "Sending..." : "Send message"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
