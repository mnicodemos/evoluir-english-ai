import { describe, expect, it } from "vitest";

import {
  GEMINI_TTS_FALLBACK_MODEL,
  GEMINI_TTS_MODEL,
  GEMINI_TTS_VOICES,
  parseTtsStreamEvent,
  ttsInteractionBody,
} from "@/lib/ttsInteractions";

describe("ttsInteractionBody", () => {
  it("sends the line verbatim with the style as metadata, EVO's voice, raw PCM streaming", () => {
    const body = JSON.parse(
      ttsInteractionBody(GEMINI_TTS_MODEL, "What do they mean? Pause and answer.", "Kore"),
    ) as Record<string, unknown>;
    expect(body["model"]).toBe("gemini-3.8-flash-tts");
    expect(body["stream"]).toBe(true);
    expect(body["response_format"]).toEqual({
      type: "audio",
      mime_type: "audio/l16",
      sample_rate: 24000,
    });
    expect(body["generation_config"]).toEqual({ speech_config: [{ voice: "Kore" }] });
    const input = body["input"] as Array<{ content: Array<Record<string, unknown>> }>;
    // The transcript is the line itself: no framing text for the model to read
    // aloud or obey; the delivery direction rides in the annotation.
    expect(input[0]?.content[0]?.["text"]).toBe("What do they mean? Pause and answer.");
    expect(input[0]?.content[0]?.["annotations"]).toEqual([
      { type: "speech_metadata", style: expect.stringContaining("Brazilian learner") },
    ]);
  });

  it("keeps EVO as Kore and Leo as Puck, with the Lite tier as reserve", () => {
    expect(GEMINI_TTS_VOICES).toEqual({ evo: "Kore", host: "Puck" });
    expect(GEMINI_TTS_FALLBACK_MODEL).toBe("gemini-3.8-flash-lite-tts");
  });
});

describe("parseTtsStreamEvent", () => {
  it("reads audio chunks from step.delta events", () => {
    expect(
      parseTtsStreamEvent(
        JSON.stringify({ event_type: "step.delta", delta: { type: "audio", data: "QUJD" } }),
      ),
    ).toEqual({ audio: "QUJD" });
  });

  it("maps the final usage to the shape pricing reads", () => {
    expect(
      parseTtsStreamEvent(
        JSON.stringify({
          event_type: "interaction.completed",
          interaction: {
            usage: {
              total_input_tokens: 12,
              total_output_tokens: 250,
              total_thought_tokens: 0,
              total_cached_tokens: 0,
            },
          },
        }),
      ),
    ).toEqual({
      usage: {
        promptTokenCount: 12,
        candidatesTokenCount: 250,
        thoughtsTokenCount: 0,
        cachedContentTokenCount: 0,
      },
    });
  });

  it("ignores keep-alives, step markers and [DONE]", () => {
    expect(parseTtsStreamEvent("[DONE]")).toEqual({});
    expect(parseTtsStreamEvent(JSON.stringify({ event_type: "step.start" }))).toEqual({});
    expect(
      parseTtsStreamEvent(
        JSON.stringify({ event_type: "step.delta", delta: { type: "text", text: "hi" } }),
      ),
    ).toEqual({});
  });
});
