import { describe, expect, it } from "vitest";

import {
  base64PcmSeconds,
  maxSpeechSeconds,
  shortSpeechPlausible,
  speechBursts,
  speechPlausibility,
  speechRequestText,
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
    // One word may not take five seconds: that allowance let a repeated word
    // plus a neighbouring line pass as its reading (owner test, 2026-12-16).
    expect(maxSpeechSeconds("cat")).toBeLessThan(3);
    expect(speechPlausibility("isn't.", 4.5)).toBe("too_long");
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
    const { SPEECH_TEXT_MAX_CHARS, TTS_CACHE_MAX_BYTES, ttsCacheBytes } =
      await import("@/lib/speechPlausibility");
    const longest = maxSpeechSeconds("a".repeat(SPEECH_TEXT_MAX_CHARS));
    expect(ttsCacheBytes(longest)).toBeLessThan(TTS_CACHE_MAX_BYTES);
  });
});

describe("speechRequestText (an isolated word is a finished utterance)", () => {
  it("closes a bare word or short phrase with a full stop", () => {
    expect(speechRequestText("is")).toBe("is.");
    expect(speechRequestText("isn't")).toBe("isn't.");
    expect(speechRequestText("wake up")).toBe("wake up.");
  });

  it("leaves sentences and longer lines untouched", () => {
    expect(speechRequestText("Thank you.")).toBe("Thank you.");
    expect(speechRequestText("What time do you get up")).toBe("What time do you get up");
    expect(speechRequestText("  Good   morning  ")).toBe("Good morning.");
  });
});

describe("shortSpeechPlausible (no repeated word, no neighbouring line)", () => {
  const tone = (seconds: number) => {
    const samples = new Float32Array(Math.round(seconds * 24_000));
    for (let index = 0; index < samples.length; index += 1)
      samples[index] = Math.sin(index / 10) * 0.5;
    return samples;
  };
  const silence = (seconds: number) => new Float32Array(Math.round(seconds * 24_000));
  const join = (...parts: Float32Array[]) => {
    const samples = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
    let offset = 0;
    for (const part of parts) {
      samples.set(part, offset);
      offset += part.length;
    }
    return samples;
  };

  it("counts bursts of voice separated by silence", () => {
    expect(speechBursts(tone(0.5))).toBe(1);
    expect(speechBursts(join(tone(0.3), silence(0.4), tone(0.3)))).toBe(2);
    expect(speechBursts(silence(1))).toBe(0);
  });

  it("accepts one word read once and refuses it repeated with a neighbour", () => {
    expect(shortSpeechPlausible("isn't.", join(silence(0.1), tone(0.5), silence(0.2)))).toBe(true);
    // "Isn't Isn't Isn't It It It…" and "is is Thank you." (2026-12-16).
    const repeated = join(
      tone(0.3),
      silence(0.35),
      tone(0.3),
      silence(0.35),
      tone(0.3),
      silence(0.35),
      tone(0.25),
      silence(0.35),
      tone(0.25),
    );
    expect(shortSpeechPlausible("isn't.", repeated)).toBe(false);
    const neighbour = join(tone(0.25), silence(0.35), tone(0.25), silence(0.35), tone(0.6));
    expect(shortSpeechPlausible("is.", neighbour)).toBe(false);
  });

  it("refuses silent audio instead of playing it as a mute word (2026-12-18)", () => {
    expect(shortSpeechPlausible("recapitulate.", silence(0.8))).toBe(false);
    expect(shortSpeechPlausible("recapitulate.", join(silence(0.1), tone(0.6)))).toBe(true);
  });

  it("keeps longer lines on the duration rule alone", () => {
    const many = join(tone(0.3), silence(0.4), tone(0.3), silence(0.4), tone(0.3));
    expect(shortSpeechPlausible("Pause and answer out loud now please.", many)).toBe(true);
  });
});
