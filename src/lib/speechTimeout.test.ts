import { describe, expect, it } from "vitest";

import {
  preparationBackoffActive,
  SPEECH_FIRST_AUDIO_MS,
  SPEECH_PREPARATION_BACKOFF_MS,
  SPEECH_REQUEST_MS,
  SPEECH_STALL_MS,
  SPEECH_TOTAL_MS,
  speechDeadlinesFor,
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

describe("speechDeadlinesFor", () => {
  it("keeps short lines on the fast fallback budget", () => {
    expect(speechDeadlinesFor("City")).toEqual({
      firstAudioMs: SPEECH_FIRST_AUDIO_MS,
      totalMs: SPEECH_TOTAL_MS,
      requestMs: SPEECH_REQUEST_MS,
      stallMs: SPEECH_STALL_MS,
    });
  });

  it("gives a long C2 line time proportional to its length, capped", () => {
    const long = "x".repeat(440);
    const deadlines = speechDeadlinesFor(long);
    expect(deadlines.firstAudioMs).toBeGreaterThan(SPEECH_FIRST_AUDIO_MS);
    expect(deadlines.totalMs).toBeGreaterThan(SPEECH_TOTAL_MS);
    expect(deadlines.requestMs).toBeGreaterThan(deadlines.totalMs);
    const huge = speechDeadlinesFor("x".repeat(5_000));
    expect(deadlines.stallMs).toBeGreaterThan(SPEECH_STALL_MS);
    expect(huge.stallMs).toBeLessThanOrEqual(12_000);
    expect(huge.firstAudioMs).toBeLessThanOrEqual(18_000);
    expect(huge.totalMs).toBeLessThanOrEqual(40_000);
    expect(huge.requestMs).toBeLessThanOrEqual(45_000);
    // The stream wait honours the longer deadlines for that line.
    expect(speechStreamWaitMs(0, null, SPEECH_FIRST_AUDIO_MS, deadlines)).toBeGreaterThan(0);
  });
});

describe("preparationBackoffActive", () => {
  it("holds a failed or cache-missed preparation for a minute, then frees it", () => {
    const until = 10_000 + SPEECH_PREPARATION_BACKOFF_MS;
    expect(SPEECH_PREPARATION_BACKOFF_MS).toBe(60_000);
    expect(preparationBackoffActive(until, 10_000)).toBe(true);
    expect(preparationBackoffActive(until, until - 1)).toBe(true);
    expect(preparationBackoffActive(until, until)).toBe(false);
    expect(preparationBackoffActive(0, 10_000)).toBe(false);
  });
});
