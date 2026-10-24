import { useEffect } from "react";
import { subscribeToLearnerFeedback } from "../services/firestore-feedback.service";
import { useLearnerFeedbackStore } from "../stores/learner-feedback.store";

export function useLearnerFeedbackSync(learnerId: string): void {
  const beginSession = useLearnerFeedbackStore((state) => state.beginSession);
  const applyItems = useLearnerFeedbackStore((state) => state.applyItems);
  const setError = useLearnerFeedbackStore((state) => state.setError);

  useEffect(() => {
    beginSession(learnerId);

    if (!learnerId.trim()) {
      return;
    }

    return subscribeToLearnerFeedback({
      learnerId,
      onItems: applyItems,
      onError: setError,
    });
  }, [applyItems, beginSession, learnerId, setError]);
}
