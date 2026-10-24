import { useSupportInboxSync } from "../hooks/useSupportInbox";
import { SupportNotificationStack } from "./SupportNotificationStack";

type SupportInboxBridgeProps = {
  learnerId: string;
};

/**
 * Mounts the single learner-side support listener and the floating
 * notification surface. Rendered once from the authenticated app shell.
 */
export function SupportInboxBridge({ learnerId }: SupportInboxBridgeProps) {
  useSupportInboxSync(learnerId);

  return <SupportNotificationStack />;
}
