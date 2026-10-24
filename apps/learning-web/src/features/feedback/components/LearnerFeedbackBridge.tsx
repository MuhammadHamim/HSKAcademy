import { useLearnerFeedbackSync } from "../hooks/useLearnerFeedbackSync";

type LearnerFeedbackBridgeProps = {
  learnerId: string;
};

/**
 * Keeps one shared realtime listener for the signed-in learner's feedback.
 * Mounted once from the app shell so the nav badge and feedback page stay in
 * sync without opening duplicate listeners.
 */
export function LearnerFeedbackBridge({
  learnerId,
}: LearnerFeedbackBridgeProps) {
  useLearnerFeedbackSync(learnerId);

  return null;
}
