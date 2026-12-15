import type { GeminiUsageMetadata } from "@/lib/aiPricing";

/**
 * Gemini 3.8 TTS on the Interactions API (owner report, 2026-12-15: every
 * lesson line failed with Voz 502; the old gemini-2.5-flash-preview-tts is a
 * preview model Google shuts down on 2026-12-18, already degraded).
 *
 * The 3.8 models are not a drop-in rename: they are called through
 * POST /v1beta/interactions, the text is a verbatim transcript (delivery goes
 * in the speech_metadata style, never inside the text, so a question or an
 * instruction in the line is spoken, not obeyed), and streaming returns
 * headerless 24 kHz 16-bit PCM in step.delta audio events — the same PCM the
 * browser and the shared cache already handle. EVO stays Kore and Leo (host)
 * stays Puck: both are prebuilt voices of the new model.
 */
export const GEMINI_TTS_MODEL = "gemini-3.8-flash-tts";
/** Same request, cheaper/faster tier: the server-side reserve when Flash fails. */
export const GEMINI_TTS_FALLBACK_MODEL = "gemini-3.8-flash-lite-tts";

export const GEMINI_TTS_VOICES = { evo: "Kore", host: "Puck" } as const;

/** Delivery direction for every line; the transcript itself stays verbatim. */
export const TTS_STYLE =
  "clearly and naturally in English for a Brazilian learner, reading the text exactly as written, never translating it or adding words";

/** The Interactions request body for one line, streamed as raw PCM. */
export function ttsInteractionBody(model: string, text: string, voiceName: string): string {
  return JSON.stringify({
    model,
    input: [
      {
        type: "user_input",
        content: [
          {
            type: "text",
            text,
            annotations: [{ type: "speech_metadata", style: TTS_STYLE }],
          },
        ],
      },
    ],
    response_format: { type: "audio", mime_type: "audio/l16", sample_rate: 24000 },
    generation_config: { speech_config: [{ voice: voiceName }] },
    stream: true,
  });
}

export type TtsStreamEvent = {
  /** Base64 PCM chunk, when the event carries audio. */
  audio?: string;
  /** Final token counts, mapped to the generateContent shape pricing reads. */
  usage?: GeminiUsageMetadata;
};

/**
 * One SSE `data:` payload of the Interactions stream. Audio arrives as
 * step.delta events whose delta.type is "audio"; the totals arrive on
 * interaction.completed as interaction.usage. Anything else (created, step
 * start/stop, keep-alives, [DONE]) carries neither.
 */
export function parseTtsStreamEvent(data: string): TtsStreamEvent {
  let payload: {
    event_type?: string;
    delta?: { type?: string; data?: string };
    interaction?: {
      usage?: {
        total_input_tokens?: number;
        total_output_tokens?: number;
        total_thought_tokens?: number;
        total_cached_tokens?: number;
      };
    };
  };
  try {
    payload = JSON.parse(data) as typeof payload;
  } catch {
    return {};
  }
  const event: TtsStreamEvent = {};
  if (
    payload.event_type === "step.delta" &&
    payload.delta?.type === "audio" &&
    payload.delta.data
  ) {
    event.audio = payload.delta.data;
  }
  const usage = payload.interaction?.usage;
  if (usage && typeof usage.total_input_tokens === "number") {
    event.usage = {
      promptTokenCount: usage.total_input_tokens,
      candidatesTokenCount: usage.total_output_tokens ?? 0,
      thoughtsTokenCount: usage.total_thought_tokens ?? 0,
      cachedContentTokenCount: usage.total_cached_tokens ?? 0,
    };
  }
  return event;
}
