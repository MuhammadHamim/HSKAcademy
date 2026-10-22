type AudioMode = "idle" | "audio" | "tts";

export type AudioState = {
  mode: AudioMode;
  url?: string;
  ttsText?: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
};

const INITIAL_STATE: AudioState = {
  mode: "idle",
  url: undefined,
  ttsText: undefined,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
};

let audioElement: HTMLAudioElement | null = null;
let state: AudioState = { ...INITIAL_STATE };
const listeners = new Set<(nextState: AudioState) => void>();
const preloadedAudio = new Map<string, HTMLAudioElement>();
const preloadingAudio = new Map<string, Promise<void>>();
let playbackRequestId = 0;
let globalPlayListenerRegistered = false;
let globalLifecycleListenerRegistered = false;

function notify(): void {
  const snapshot = { ...state };
  listeners.forEach((listener) => listener(snapshot));
}

function updateState(partial: Partial<AudioState>): void {
  state = { ...state, ...partial };
  notify();
}

function stopTts(): void {
  if (typeof window === "undefined" || !window.speechSynthesis) {
    return;
  }

  window.speechSynthesis.cancel();
}

function pauseOtherAudioElements(exclude?: HTMLAudioElement | null): void {
  if (typeof document === "undefined") {
    return;
  }

  document.querySelectorAll("audio").forEach((element) => {
    if (element !== exclude) {
      element.pause();
    }
  });
}

function stopAudioPlayback(resetTime: boolean): void {
  if (!audioElement) {
    return;
  }

  audioElement.pause();

  if (resetTime) {
    audioElement.currentTime = 0;
  }

  updateState({
    isPlaying: false,
    currentTime: resetTime ? 0 : audioElement.currentTime || 0,
  });
}

function registerGlobalPlayListener(): void {
  if (globalPlayListenerRegistered || typeof document === "undefined") {
    return;
  }

  globalPlayListenerRegistered = true;
  document.addEventListener(
    "play",
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLAudioElement)) {
        return;
      }

      if (target === audioElement) {
        return;
      }

      stopAudioPlayback(false);
      stopTts();
    },
    true,
  );

  if (!globalLifecycleListenerRegistered) {
    globalLifecycleListenerRegistered = true;

    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", () => {
        stopAllAudioPlayback(true);
      });
    }
  }
}

function ensureAudioElement(): HTMLAudioElement {
  registerGlobalPlayListener();

  if (audioElement) {
    return audioElement;
  }

  audioElement = new Audio();
  audioElement.preload = "metadata";
  audioElement.addEventListener("loadedmetadata", () => {
    if (!audioElement) {
      return;
    }

    const nextDuration = Number.isFinite(audioElement.duration)
      ? audioElement.duration
      : 0;
    updateState({ duration: nextDuration });
  });
  audioElement.addEventListener("durationchange", () => {
    if (!audioElement) {
      return;
    }

    const nextDuration = Number.isFinite(audioElement.duration)
      ? audioElement.duration
      : 0;
    updateState({ duration: nextDuration });
  });
  audioElement.addEventListener("timeupdate", () => {
    if (!audioElement) {
      return;
    }

    updateState({ currentTime: audioElement.currentTime || 0 });
  });
  audioElement.addEventListener("play", () => {
    updateState({ isPlaying: true, mode: "audio" });
  });
  audioElement.addEventListener("pause", () => {
    updateState({ isPlaying: false });
  });
  audioElement.addEventListener("ended", () => {
    if (audioElement) {
      audioElement.currentTime = 0;
    }
    updateState({ isPlaying: false, currentTime: 0 });
  });

  return audioElement;
}

function createPreloadedAudio(audioUrl: string): HTMLAudioElement {
  const audio = new Audio();
  audio.preload = "auto";
  audio.src = audioUrl;
  return audio;
}

export function preloadAudio(audioUrl?: string): Promise<void> {
  if (!audioUrl || typeof window === "undefined") {
    return Promise.resolve();
  }

  if (preloadedAudio.has(audioUrl)) {
    return Promise.resolve();
  }

  const existingRequest = preloadingAudio.get(audioUrl);
  if (existingRequest) {
    return existingRequest;
  }

  const audio = createPreloadedAudio(audioUrl);
  const request = new Promise<void>((resolve) => {
    const finish = () => {
      audio.removeEventListener("canplaythrough", finish);
      audio.removeEventListener("loadeddata", finish);
      audio.removeEventListener("error", finish);
      if (!audio.error) {
        preloadedAudio.set(audioUrl, audio);
      }
      preloadingAudio.delete(audioUrl);
      resolve();
    };

    audio.addEventListener("canplaythrough", finish, { once: true });
    audio.addEventListener("loadeddata", finish, { once: true });
    audio.addEventListener("error", finish, { once: true });
    audio.load();
  });

  preloadingAudio.set(audioUrl, request);
  return request;
}

export function preloadAudioUrls(
  audioUrls: ReadonlyArray<string | undefined>,
): void {
  const uniqueUrls = new Set(
    audioUrls.filter((audioUrl): audioUrl is string => Boolean(audioUrl)),
  );
  uniqueUrls.forEach((audioUrl) => {
    void preloadAudio(audioUrl);
  });
}

export function getAudioState(): AudioState {
  return { ...state };
}

export function subscribeAudioState(
  listener: (nextState: AudioState) => void,
): () => void {
  listeners.add(listener);
  listener({ ...state });

  return () => {
    listeners.delete(listener);
  };
}

export function prepareAudio(audioUrl?: string): void {
  if (!audioUrl) {
    return;
  }

  void preloadAudio(audioUrl);
  const audio = ensureAudioElement();

  if (state.mode === "tts" && state.isPlaying) {
    return;
  }

  if (state.isPlaying && state.url && state.url !== audioUrl) {
    return;
  }

  if (state.url === audioUrl) {
    return;
  }

  audio.src = audioUrl;
  audio.currentTime = 0;
  audio.load();

  updateState({
    mode: "audio",
    url: audioUrl,
    ttsText: undefined,
    currentTime: 0,
    duration: Number.isFinite(audio.duration) ? audio.duration : 0,
  });
}

export function seekAudio(targetTime: number): void {
  if (!audioElement || state.mode !== "audio") {
    return;
  }

  const upperBound = Number.isFinite(audioElement.duration)
    ? audioElement.duration
    : state.duration;

  if (!Number.isFinite(upperBound) || upperBound <= 0) {
    audioElement.currentTime = 0;
    updateState({ currentTime: 0 });
    return;
  }

  const nextTime = Math.min(upperBound, Math.max(0, targetTime));
  audioElement.currentTime = nextTime;
  updateState({ currentTime: nextTime });
}

export function stopAllAudioPlayback(resetTime = true): void {
  stopAudioPlayback(resetTime);
  stopTts();

  updateState({
    mode: "idle",
    url: undefined,
    ttsText: undefined,
    isPlaying: false,
    currentTime: resetTime ? 0 : state.currentTime,
    duration: resetTime ? 0 : state.duration,
  });
}

export async function playAudioOrTts(
  audioUrl: string | undefined,
  textFallback: string,
  options: { restart?: boolean } = {},
): Promise<void> {
  registerGlobalPlayListener();
  const requestId = ++playbackRequestId;
  const shouldRestart = options.restart === true;

  if (audioUrl) {
    const audio = ensureAudioElement();

    if (state.mode === "audio" && state.url === audioUrl) {
      if (!shouldRestart && !audio.paused) {
        audio.pause();
        return;
      }

      if (!shouldRestart && (
        audio.ended ||
        (Number.isFinite(audio.duration) && audio.currentTime >= audio.duration)
      )) {
        audio.currentTime = 0;
        updateState({ currentTime: 0 });
      }

      if (!shouldRestart) {
        pauseOtherAudioElements(audio);
        stopTts();
        try {
          await audio.play();
        } catch {
          if (requestId === playbackRequestId) {
            updateState({ isPlaying: false });
          }
        }
        return;
      }
    }

    stopTts();
    stopAudioPlayback(true);
    pauseOtherAudioElements(audio);
    void preloadAudio(audioUrl);
    audio.src = audioUrl;
    audio.currentTime = 0;
    if (shouldRestart) {
      audio.load();
    }

    updateState({
      mode: "audio",
      url: audioUrl,
      ttsText: undefined,
      currentTime: 0,
      duration: Number.isFinite(audio.duration) ? audio.duration : 0,
    });

    try {
      await audio.play();
    } catch {
      if (requestId === playbackRequestId) {
        updateState({ isPlaying: false });
      }
    }
    return;
  }

  if (typeof window === "undefined" || !window.speechSynthesis) {
    return;
  }

  const resolvedText = textFallback.trim();
  if (!resolvedText) {
    stopAudioPlayback(false);
    stopTts();
    updateState({ ...INITIAL_STATE });
    return;
  }

  if (
    !shouldRestart &&
    state.mode === "tts" &&
    state.isPlaying &&
    state.ttsText === resolvedText
  ) {
    stopTts();
    updateState({ mode: "idle", isPlaying: false, ttsText: undefined });
    return;
  }

  pauseOtherAudioElements();
  stopAudioPlayback(false);
  stopTts();

  const utterance = new SpeechSynthesisUtterance(resolvedText);
  utterance.lang = "zh-CN";
  utterance.onend = () => {
    if (requestId === playbackRequestId) {
      updateState({ mode: "idle", isPlaying: false, ttsText: undefined });
    }
  };
  utterance.onerror = () => {
    if (requestId === playbackRequestId) {
      updateState({ mode: "idle", isPlaying: false, ttsText: undefined });
    }
  };

  updateState({
    mode: "tts",
    isPlaying: true,
    ttsText: resolvedText,
    url: undefined,
    currentTime: 0,
    duration: 0,
  });

  window.speechSynthesis.speak(utterance);
}
