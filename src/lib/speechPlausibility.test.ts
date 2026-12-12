import { describe, expect, it } from "vitest";

import {
  base64PcmSeconds,
  maxSpeechSeconds,
  speechPlausibility,
  ttsPrompt,
} from "./speechPlausibility";

const CHALLENGE = "but it is a Pyrrhic victory, what do they mean? Pause and answer out loud.";

describe("speechPlausibility", () => {
  it("accepts the readings measured for the challenge line (5.7 to 8.3 s)", () => {
    expect(speechPlausibility(CHALLENGE, 5.7)).toBe("ok");
    expect(speechPlausibility(CHALLENGE, 8.3)).toBe("ok");
  });

  it("refuses the improvised answers the voice model returned (31.6 and 71.5 s)", () => {
    expect(speechPlausibility(CHALLENGE, 31.6)).toBe("too_long");
    expect(speechPlausibility(CHALLENGE, 71.5)).toBe("too_long");
  });

  it("refuses a lone 'Thank you' in place of a whole line", () => {
    expect(speechPlausibility(CHALLENGE, 0.8)).toBe("too_short");
  });

  it("keeps single words and short sentences, even spoken slowly", () => {
    expect(speechPlausibility("cat", 0.5)).toBe("ok");
    expect(speechPlausibility("cat", 2.5)).toBe("ok");
    expect(speechPlausibility("Now repeat the sentence out loud.", 2.6)).toBe("ok");
    expect(maxSpeechSeconds("cat")).toBeGreaterThan(5);
  });

  it("measures base64 PCM chunks in seconds", () => {
    // 48,000 bytes of PCM are one second; base64 turns them into 64,000 characters.
    expect(base64PcmSeconds(["A".repeat(64_000)])).toBeCloseTo(1, 5);
    expect(base64PcmSeconds(["A".repeat(32_000), "A".repeat(32_000)])).toBeCloseTo(1, 5);
  });

  it("frames the text as a transcript to read, never as an instruction", () => {
    const prompt = ttsPrompt(CHALLENGE);
    expect(prompt).toContain("word for word");
    expect(prompt.endsWith(`Transcript: ${CHALLENGE}`)).toBe(true);
  });
});

describe("tts cache size", () => {
  it("fits the longest believable audio of the longest accepted text", async () => {
    const { SPEECH_TEXT_MAX_CHARS, TTS_CACHE_MAX_BYTES, ttsCacheBytes } = await import(
      "@/lib/speechPlausibility"
    );
    const longest = maxSpeechSeconds("a".repeat(SPEECH_TEXT_MAX_CHARS));
    expect(ttsCacheBytes(longest)).toBeLessThan(TTS_CACHE_MAX_BYTES);
    // The old 5 MB limit did not.
    expect(ttsCacheBytes(longest)).toBeGreaterThan(5 * 1024 * 1024);
  });
});
