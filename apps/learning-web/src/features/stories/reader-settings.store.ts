import { create } from "zustand";
import type { ReaderSettings } from "./types";

const KEY = "hsk-story-reader-settings:v1";
const DEFAULTS: ReaderSettings = {
  pinyinMode: "off",
  fontSizePx: 36,
  toneColors: false,
  showTranslation: false,
  playbackRate: 1,
};
function readSettings(): ReaderSettings {
  try {
    const stored = JSON.parse(
      localStorage.getItem(KEY) || "{}",
    ) as Partial<ReaderSettings> & { fontSize?: string };
    const legacySizes: Record<string, number> = {
      sm: 24,
      md: 30,
      lg: 36,
      xl: 48,
    };
    return {
      ...DEFAULTS,
      ...stored,
      fontSizePx: Number(
        stored.fontSizePx ??
          legacySizes[stored.fontSize ?? ""] ??
          DEFAULTS.fontSizePx,
      ),
    };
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
          fontSizePx: next.fontSizePx,
          toneColors: next.toneColors,
          showTranslation: next.showTranslation,
          playbackRate: next.playbackRate,
        }),
      );
      return next;
    }),
}));
if (typeof window !== "undefined") useReaderSettings.setState(readSettings());
