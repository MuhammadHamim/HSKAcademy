const OPEN_LEARNER_FEEDBACK_EVENT = "hskacademy:feedback:open";

export function requestLearnerFeedbackOpen(): void {
  window.dispatchEvent(new Event(OPEN_LEARNER_FEEDBACK_EVENT));
}

export function subscribeToLearnerFeedbackOpen(
  listener: () => void,
): () => void {
  window.addEventListener(OPEN_LEARNER_FEEDBACK_EVENT, listener);
  return () => window.removeEventListener(OPEN_LEARNER_FEEDBACK_EVENT, listener);
}
