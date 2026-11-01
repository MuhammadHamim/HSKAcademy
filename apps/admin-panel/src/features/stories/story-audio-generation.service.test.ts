import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isRetryableStoryAudioError,
  retryStoryAudioRequest,
} from "./story-audio-retry";

describe("isRetryableStoryAudioError", () => {
  afterEach(() => vi.useRealTimers());

  it.each([408, 429, 500, 502, 503, 504])(
    "retries transient HTTP status %i",
    (status) => {
      expect(
        isRetryableStoryAudioError({ response: { status } }),
      ).toBe(true);
    },
  );

  it("retries network timeouts but not authorization or validation errors", () => {
    expect(
      isRetryableStoryAudioError({ code: "ECONNABORTED" }),
    ).toBe(true);
    expect(
      isRetryableStoryAudioError({ response: { status: 401 } }),
    ).toBe(false);
    expect(
      isRetryableStoryAudioError({ response: { status: 400 } }),
    ).toBe(false);
  });

  it("retries transient timeouts and returns after the next successful request", async () => {
    vi.useFakeTimers();
    const request = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce({ response: { status: 504 } })
      .mockRejectedValueOnce({ response: { status: 502 } })
      .mockResolvedValueOnce("audio uploaded");
    const onRetry = vi.fn();

    const result = retryStoryAudioRequest(request, onRetry);
    await vi.runAllTimersAsync();

    await expect(result).resolves.toBe("audio uploaded");
    expect(request).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenNthCalledWith(1, 2);
    expect(onRetry).toHaveBeenNthCalledWith(2, 3);
  });
});
