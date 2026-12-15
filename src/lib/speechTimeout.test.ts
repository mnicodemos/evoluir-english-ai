import { describe, expect, it } from "vitest";

import {
  SPEECH_FIRST_AUDIO_MS,
  SPEECH_REQUEST_MS,
  SPEECH_STALL_MS,
  SPEECH_TOTAL_MS,
  speechRequestRemainingMs,
  speechRetryFits,
  speechStreamWaitMs,
} from "@/lib/speech";

describe("speechStreamWaitMs", () => {
  it("bounds the wait for the first sound", () => {
    expect(speechStreamWaitMs(0, null, 0)).toBe(SPEECH_FIRST_AUDIO_MS);
    expect(speechStreamWaitMs(0, null, SPEECH_FIRST_AUDIO_MS)).toBe(0);
    expect(speechStreamWaitMs(0, null, SPEECH_FIRST_AUDIO_MS + 1)).toBeLessThan(0);
  });

  it("measures later waits from the last sound, so keep-alives cannot extend them", () => {
    const lastAudioAt = 5_000;
    expect(speechStreamWaitMs(0, lastAudioAt, lastAudioAt)).toBe(SPEECH_STALL_MS);
    expect(speechStreamWaitMs(0, lastAudioAt, lastAudioAt + SPEECH_STALL_MS)).toBe(0);
  });

  it("never lets the whole stream pass the total deadline", () => {
    const lastAudioAt = SPEECH_TOTAL_MS - 1_000;
    expect(speechStreamWaitMs(0, lastAudioAt, lastAudioAt)).toBe(1_000);
    expect(speechStreamWaitMs(0, lastAudioAt, SPEECH_TOTAL_MS)).toBe(0);
  });
});

describe("whole-request voice budget", () => {
  it("keeps every wait short enough to reach the fallback in seconds", () => {
    // Owner retest, 2026-12-15: about 100 s on "Preparando o áudio desta
    // fala…" before the error path was still far too long.
    expect(SPEECH_FIRST_AUDIO_MS).toBeLessThanOrEqual(6_000);
    expect(SPEECH_TOTAL_MS).toBeLessThanOrEqual(12_000);
    expect(SPEECH_REQUEST_MS).toBeLessThanOrEqual(15_000);
  });

  it("counts retries and pauses against the same budget", () => {
    expect(speechRequestRemainingMs(0, 0)).toBe(SPEECH_REQUEST_MS);
    expect(speechRequestRemainingMs(0, SPEECH_REQUEST_MS)).toBe(0);
    // A fast refusal can be asked again; a slow empty stream cannot, so the
    // screen falls back instead of starting another long wait.
    expect(speechRetryFits(0, 1_000, 1_500)).toBe(true);
    expect(speechRetryFits(0, SPEECH_REQUEST_MS - 5_000, 1_500)).toBe(false);
    expect(speechRetryFits(0, SPEECH_REQUEST_MS, 0)).toBe(false);
  });
});
