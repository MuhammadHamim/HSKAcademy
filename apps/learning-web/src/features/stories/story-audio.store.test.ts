import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  useStoryAudioStore,
  type StoryAudioTrack,
} from "./story-audio.store";

class MockAudio extends EventTarget {
  static lastInstance: MockAudio | null = null;
  paused = true;
  ended = false;
  currentTime = 0;
  duration = 0;
  playbackRate = 1;
  preload = "";
  src = "";

  constructor() {
    super();
    MockAudio.lastInstance = this;
  }

  async play() {
    this.paused = false;
    this.ended = false;
    this.dispatchEvent(new Event("play"));
  }

  pause() {
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }

  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }

  load() {}

  finish() {
    this.paused = true;
    this.ended = true;
    this.dispatchEvent(new Event("ended"));
  }
}

describe("story audio playlist store", () => {
  beforeEach(() => {
    useStoryAudioStore.getState().stop();
    vi.stubGlobal("Audio", MockAudio);
    vi.stubGlobal("window", { dispatchEvent: vi.fn() });
  });

  it("plays segments in sequence, seeks across them, and restarts after completion", async () => {
    const track: StoryAudioTrack = {
      key: "chapter-audio",
      url: "part-1.mp3",
      urls: ["part-1.mp3", "part-2.mp3"],
      segmentDurations: [10, 20],
      storyTitle: "Test Story",
      chapterTitle: "Chapter One",
      chapterLabel: "Chapter 1",
      href: "/stories/test/chapter-1",
    };

    await useStoryAudioStore.getState().playTrack(track);
    const audio = MockAudio.lastInstance;
    expect(audio?.src).toBe("part-1.mp3");

    audio?.finish();
    expect(useStoryAudioStore.getState().segmentIndex).toBe(1);
    expect(useStoryAudioStore.getState().playing).toBe(true);
    expect(audio?.src).toBe("part-2.mp3");

    useStoryAudioStore.getState().seek(15);
    expect(useStoryAudioStore.getState().segmentIndex).toBe(1);
    expect(useStoryAudioStore.getState().currentTime).toBe(15);
    expect(audio?.src).toBe("part-2.mp3");

    audio?.finish();
    expect(useStoryAudioStore.getState().currentTime).toBe(30);
    expect(useStoryAudioStore.getState().playing).toBe(false);

    await useStoryAudioStore.getState().playTrack(track);
    expect(useStoryAudioStore.getState().segmentIndex).toBe(0);
    expect(useStoryAudioStore.getState().currentTime).toBe(0);
    expect(audio?.src).toBe("part-1.mp3");
    expect(useStoryAudioStore.getState().playing).toBe(true);
  });
});
