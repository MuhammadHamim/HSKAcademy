import { create } from "zustand";

export type StoryAudioTrack = {
  url: string;
  storyTitle: string;
  chapterTitle: string;
  chapterLabel: string;
  href: string;
};

type StoryAudioState = {
  track: StoryAudioTrack | null;
  playing: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  playTrack: (track: StoryAudioTrack, playbackRate?: number) => Promise<void>;
  toggle: () => Promise<void>;
  pause: () => void;
  seek: (time: number) => void;
  setRate: (rate: number) => void;
  stop: () => void;
};

let audio: HTMLAudioElement | null = null;

function getAudio() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = "metadata";
  audio.addEventListener("play", () =>
    useStoryAudioStore.setState({ playing: true }),
  );
  audio.addEventListener("pause", () =>
    useStoryAudioStore.setState({ playing: !(audio?.paused ?? true) }),
  );
  audio.addEventListener("timeupdate", () =>
    useStoryAudioStore.setState({
      currentTime: audio?.currentTime ?? 0,
      duration: Number.isFinite(audio?.duration) ? audio!.duration : 0,
    }),
  );
  audio.addEventListener("loadedmetadata", () =>
    useStoryAudioStore.setState({
      duration: Number.isFinite(audio?.duration) ? audio!.duration : 0,
    }),
  );
  audio.addEventListener("ended", () => {
    useStoryAudioStore.setState({ playing: false });
    window.dispatchEvent(
      new CustomEvent("story-audio-ended", {
        detail: useStoryAudioStore.getState().track,
      }),
    );
  });
  audio.addEventListener("error", () =>
    useStoryAudioStore.setState({ playing: false }),
  );
  return audio;
}

export const useStoryAudioStore = create<StoryAudioState>((set, get) => ({
  track: null,
  playing: false,
  currentTime: 0,
  duration: 0,
  playbackRate: 1,
  playTrack: async (track, playbackRate) => {
    const player = getAudio();
    const current = get().track;
    if (current?.url !== track.url) {
      player.pause();
      player.src = track.url;
      player.currentTime = 0;
      set({ track, currentTime: 0, duration: 0 });
    } else if (
      current.href !== track.href ||
      current.chapterTitle !== track.chapterTitle
    ) {
      set({ track });
    }
    if (playbackRate !== undefined) {
      player.playbackRate = playbackRate;
      set({ playbackRate });
    }
    await player.play();
  },
  toggle: async () => {
    if (!get().track) return;
    const player = getAudio();
    if (player.paused) await player.play();
    else player.pause();
  },
  pause: () => audio?.pause(),
  seek: (time) => {
    if (!audio || !Number.isFinite(time)) return;
    audio.currentTime = Math.max(
      0,
      Math.min(time, Number.isFinite(audio.duration) ? audio.duration : time),
    );
    set({ currentTime: audio.currentTime });
  },
  setRate: (rate) => {
    if (audio) audio.playbackRate = rate;
    set({ playbackRate: rate });
  },
  stop: () => {
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    set({ track: null, playing: false, currentTime: 0, duration: 0 });
  },
}));
