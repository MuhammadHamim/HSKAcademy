import { create } from "zustand";

export type StoryAudioTrack = {
  key: string;
  url: string;
  urls: string[];
  segmentDurations: number[];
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
  segmentIndex: number;
  playbackRate: number;
  playTrack: (track: StoryAudioTrack, playbackRate?: number) => Promise<void>;
  toggle: () => Promise<void>;
  pause: () => void;
  seek: (time: number) => void;
  setRate: (rate: number) => void;
  stop: () => void;
};

let audio: HTMLAudioElement | null = null;
const measuredDurations = new Map<string, number>();

function trackUrls(track: StoryAudioTrack) {
  return track.urls.length ? track.urls : [track.url];
}

function segmentDuration(track: StoryAudioTrack, index: number) {
  const url = trackUrls(track)[index];
  const measured = url ? measuredDurations.get(url) : undefined;
  return measured ?? track.segmentDurations[index] ?? 0;
}

function trackDuration(track: StoryAudioTrack) {
  return trackUrls(track).reduce(
    (total, _url, index) => total + segmentDuration(track, index),
    0,
  );
}

function timeBeforeSegment(track: StoryAudioTrack, index: number) {
  let offset = 0;
  for (let current = 0; current < index; current += 1) {
    offset += segmentDuration(track, current);
  }
  return offset;
}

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
  audio.addEventListener("timeupdate", () => {
    const state = useStoryAudioStore.getState();
    if (!state.track) return;
    useStoryAudioStore.setState({
      currentTime:
        timeBeforeSegment(state.track, state.segmentIndex) +
        (audio?.currentTime ?? 0),
      duration: trackDuration(state.track),
    });
  });
  audio.addEventListener("loadedmetadata", () => {
    const state = useStoryAudioStore.getState();
    if (!state.track || !Number.isFinite(audio?.duration)) return;
    const url = trackUrls(state.track)[state.segmentIndex];
    if (url && audio!.duration > 0) measuredDurations.set(url, audio!.duration);
    useStoryAudioStore.setState({
      duration: trackDuration(state.track),
      currentTime:
        timeBeforeSegment(state.track, state.segmentIndex) +
        (audio?.currentTime ?? 0),
    });
  });
  audio.addEventListener("ended", () => {
    const state = useStoryAudioStore.getState();
    const track = state.track;
    if (!track) return;
    const urls = trackUrls(track);
    const nextIndex = state.segmentIndex + 1;
    if (nextIndex < urls.length) {
      audio!.src = urls[nextIndex]!;
      audio!.currentTime = 0;
      useStoryAudioStore.setState({
        segmentIndex: nextIndex,
        currentTime: timeBeforeSegment(track, nextIndex),
        duration: trackDuration(track),
      });
      void audio!.play().catch(() =>
        useStoryAudioStore.setState({ playing: false }),
      );
      return;
    }

    useStoryAudioStore.setState({
      playing: false,
      currentTime: trackDuration(track),
      segmentIndex: urls.length - 1,
    });
    window.dispatchEvent(
      new CustomEvent("story-audio-ended", { detail: track }),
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
  segmentIndex: 0,
  playbackRate: 1,
  playTrack: async (track, playbackRate) => {
    const player = getAudio();
    const current = get().track;
    const isSameTrack = current?.key === track.key;
    if (!isSameTrack) {
      player.pause();
      player.src = trackUrls(track)[0]!;
      player.currentTime = 0;
      set({
        track,
        currentTime: 0,
        duration: trackDuration(track),
        segmentIndex: 0,
      });
    } else if (player.ended) {
      player.src = trackUrls(track)[0]!;
      player.currentTime = 0;
      set({ currentTime: 0, segmentIndex: 0 });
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
    const track = get().track;
    if (!audio || !track || !Number.isFinite(time)) return;
    const urls = trackUrls(track);
    const target = Math.max(0, Math.min(time, trackDuration(track) || time));
    const previousIndex = get().segmentIndex;
    let offset = 0;
    let nextIndex = 0;
    for (; nextIndex < urls.length - 1; nextIndex += 1) {
      const nextDuration = segmentDuration(track, nextIndex);
      if (target < offset + nextDuration) break;
      offset += nextDuration;
    }
    const wasPlaying = !audio.paused;
    if (nextIndex !== previousIndex) audio.src = urls[nextIndex]!;
    audio.currentTime = Math.max(0, target - offset);
    set({
      segmentIndex: nextIndex,
      currentTime: target,
      duration: trackDuration(track),
    });
    if (wasPlaying && nextIndex !== previousIndex) {
      void audio.play().catch(() => set({ playing: false }));
    }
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
    set({
      track: null,
      playing: false,
      currentTime: 0,
      duration: 0,
      segmentIndex: 0,
    });
  },
}));
