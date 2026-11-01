import { describe, expect, it } from "vitest";
import { splitStoryAudioText } from "./story-audio-chunks";

describe("splitStoryAudioText", () => {
  it("groups short sentences without dropping punctuation", () => {
    expect(splitStoryAudioText("你好。你好吗？再见！", 20)).toEqual([
      "你好。你好吗？再见！",
    ]);
  });

  it("splits at sentence boundaries when the chunk limit is reached", () => {
    expect(splitStoryAudioText("第一句话。第二句话。第三句话。", 6)).toEqual([
      "第一句话。",
      "第二句话。",
      "第三句话。",
    ]);
  });

  it("hard-splits long text by Unicode characters and respects the limit", () => {
    const chunks = splitStoryAudioText("你好🙂世界。", 3);
    expect(chunks).toEqual(["你好🙂", "世界。"]);
    expect(chunks.every((chunk) => Array.from(chunk).length <= 3)).toBe(true);
  });

  it("returns no chunks for blank input and rejects an invalid limit", () => {
    expect(splitStoryAudioText("  ")).toEqual([]);
    expect(() => splitStoryAudioText("中文", 0)).toThrow(
      "Audio chunk length must be a positive integer.",
    );
  });

  it("keeps the default chunk size under the short-request limit", () => {
    const chunks = splitStoryAudioText("好".repeat(500));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => Array.from(chunk).length <= 80)).toBe(true);
  });
});
