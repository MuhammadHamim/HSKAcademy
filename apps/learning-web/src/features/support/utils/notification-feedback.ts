let audioContext: AudioContext | null = null;
let audioPrimed = false;

type AudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }

  const AudioConstructor =
    window.AudioContext ?? (window as AudioWindow).webkitAudioContext;

  if (!AudioConstructor) {
    return null;
  }

  if (!audioContext) {
    try {
      audioContext = new AudioConstructor();
    } catch {
      return null;
    }
  }

  return audioContext;
}

/**
 * Browsers require a user gesture before audio can play. Call this from a
 * pointer/touch/keydown handler so the chime is unlocked for later messages.
 */
export function primeSupportNotificationAudio(): void {
  const context = getAudioContext();
  if (!context) {
    return;
  }

  audioPrimed = true;

  if (context.state === "suspended") {
    void context.resume().catch(() => undefined);
  }
}

function playChime(context: AudioContext): void {
  const now = context.currentTime;
  const notes = [
    { frequency: 880, start: 0, duration: 0.16, peak: 0.07 },
    { frequency: 1174.66, start: 0.14, duration: 0.24, peak: 0.05 },
  ];

  for (const note of notes) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(note.frequency, now + note.start);
    gain.gain.setValueAtTime(0.0001, now + note.start);
    gain.gain.exponentialRampToValueAtTime(note.peak, now + note.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + note.start + note.duration,
    );

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now + note.start);
    oscillator.stop(now + note.start + note.duration + 0.03);
  }
}

/**
 * Soft two-note chime plus a short vibration pattern when the device supports
 * it. Failures are intentionally silent; notifications should never break
 * because audio is unavailable or blocked.
 */
export function playSupportNotificationAlert(): void {
  try {
    if (!audioPrimed) {
      primeSupportNotificationAudio();
    }

    const context = getAudioContext();

    if (context) {
      if (context.state === "running") {
        playChime(context);
      } else {
        void context
          .resume()
          .then(() => playChime(context))
          .catch(() => undefined);
      }
    }
  } catch {
    // Audio is best effort; never block the notification itself.
  }

  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate([80, 45, 80]);
    }
  } catch {
    // Vibration is optional and may be blocked by the browser.
  }
}
