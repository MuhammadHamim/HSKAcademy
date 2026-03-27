export async function playAudioOrTts(
  audioUrl: string | undefined,
  textFallback: string,
): Promise<void> {
  if (audioUrl) {
    const audio = new Audio(audioUrl);
    await audio.play();
    return;
  }

  if (typeof window === "undefined" || !window.speechSynthesis) {
    return;
  }

  const utterance = new SpeechSynthesisUtterance(textFallback);
  utterance.lang = "zh-CN";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}
