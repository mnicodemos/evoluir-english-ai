import { describe, expect, it } from "vitest";

import {
  SPEECH_FIRST_AUDIO_MS,
  SPEECH_STALL_MS,
  SPEECH_TOTAL_MS,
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
