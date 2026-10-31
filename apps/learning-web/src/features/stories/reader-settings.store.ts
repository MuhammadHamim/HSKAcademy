import { create } from "zustand";
import type { ReaderSettings } from "./types";

const KEY = "hsk-story-reader-settings:v1";
const DEFAULTS: ReaderSettings = {
  pinyinMode: "off",
  fontSize: "lg",
  toneColors: false,
  showTranslation: false,
  playbackRate: 1,
};
function readSettings(): ReaderSettings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return DEFAULTS;
  }
}
type ReaderStore = ReaderSettings & {
  update: (patch: Partial<ReaderSettings>) => void;
};
export const useReaderSettings = create<ReaderStore>((set) => ({
  ...DEFAULTS,
  update: (patch) =>
    set((state) => {
      const next = { ...state, ...patch };
      localStorage.setItem(
        KEY,
        JSON.stringify({
          pinyinMode: next.pinyinMode,
          fontSize: next.fontSize,
          toneColors: next.toneColors,
          showTranslation: next.showTranslation,
          playbackRate: next.playbackRate,
        }),
      );
      return next;
    }),
}));
if (typeof window !== "undefined") useReaderSettings.setState(readSettings());
