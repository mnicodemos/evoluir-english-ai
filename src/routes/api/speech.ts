import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { geminiUsageTokens, type GeminiUsageMetadata } from "@/lib/aiPricing";
import { authenticateApiRequest } from "@/lib/api-auth.server";
import {
  AiUsageError,
  countTtsCacheHit,
  finishAiUsage,
  hashAiRequest,
  loadAiLimit,
  releaseAbandonedAiUsage,
  reserveAiUsageWithWait,
} from "@/lib/ai-usage.server";
import {
  base64PcmSeconds,
  maxSpeechSeconds,
  shortSpeechPlausible,
  SPEECH_TEXT_MAX_CHARS,
  speechPlausibility,
} from "@/lib/speechPlausibility";
import {
  GEMINI_TTS_FALLBACK_MODEL,
  GEMINI_TTS_MODEL,
  GEMINI_TTS_VOICES,
  parseTtsStreamEvent,
  ttsInteractionBody,
} from "@/lib/ttsInteractions";
import { readTtsCache, writeTtsCache } from "@/lib/tts-cache.server";
import { ttsCacheKey } from "@/lib/ttsCacheKey";
import {
  isTtsDailyQuotaError,
  TTS_DAILY_LIMIT_CODE,
  TTS_DAILY_REQUEST_BUDGET,
  TTS_INFLIGHT_WAIT_MS,
  TTS_DAILY_QUOTA_CIRCUIT_MS,
  ttsQuotaDayKey,
  ttsQuotaRetryAfterSeconds,
  ttsSpeculativeAllowed,
} from "@/lib/ttsQuota";

/**
 * TTS models whose daily quota answered exhausted, and until when each is
 * skipped (Admin audit 2026-12-17: the 100/day Tier 1 cap caused 31% voice
 * failures in 24 h, and every new request still paid a doomed upstream call
 * plus its retry). Per server instance and best effort: a shared-cache hit
 * is still served, the other model is tried directly, and only when both
 * pools are exhausted does the route refuse at once, without reserving
 * usage or asking the provider again.
 */
const dailyQuotaUntilByModel = new Map<string, number>();
function dailyQuotaOpen(model: string): boolean {
  return Date.now() < (dailyQuotaUntilByModel.get(model) ?? 0);
}

/**
 * Generations asked of each model today, counted per server instance and
 * best effort like the circuit above (owner request, 2026-12-17: protect
 * the TTS quota). Speculative preparation stops generating at
 * TTS_SPECULATIVE_DAILY_CAP, so the last part of the 100/day budget is
 * left for audio a student actually tapped; a daily-quota refusal marks
 * the model spent for the day at once.
 */
const generatedTodayByModel = new Map<string, { day: string; count: number }>();
function generatedToday(model: string): number {
  const entry = generatedTodayByModel.get(model);
  return entry && entry.day === ttsQuotaDayKey(Date.now()) ? entry.count : 0;
}
function countGeneration(model: string) {
  generatedTodayByModel.set(model, {
    day: ttsQuotaDayKey(Date.now()),
    count: generatedToday(model) + 1,
  });
}
function markDailyQuotaExhausted(model: string) {
  dailyQuotaUntilByModel.set(model, Date.now() + TTS_DAILY_QUOTA_CIRCUIT_MS);
  generatedTodayByModel.set(model, {
    day: ttsQuotaDayKey(Date.now()),
    count: TTS_DAILY_REQUEST_BUDGET,
  });
}

/**
 * Fixed audio being generated right now, by shared-cache key (owner request,
 * 2026-12-17: cache fixed audios and cut test calls). Identical lines asked
 * at the same time — several accounts in the daily test, a line prepared
 * ahead in one browser and played in another — used to miss the cache
 * together and each pay a provider call for the same audio. Now the later
 * request waits a bounded moment for the first generation to land in the
 * shared cache and is served from there, with no reservation and no second
 * call; if nothing believable lands in time it generates its own, as before.
 * Per server instance and best effort, like the quota circuit above.
 */
const inFlightTtsByCacheKey = new Map<string, Promise<void>>();

const requestSchema = z.object({
  text: z.string().trim().min(1).max(SPEECH_TEXT_MAX_CHARS),
  cacheable: z.boolean().default(false),
  /**
   * Speculative preparation (the first vocabulary words, prepared before any
   * tap): answer only from the shared cache and never generate. A miss is a
   * plain 204, so opening a screen costs no provider quota for audio that
   * may never be played; the tap itself generates and caches it.
   */
  cacheOnly: z.boolean().default(false),
  /**
   * Prepared ahead of any tap (the next lesson line): may be refused
   * without generating once today's speculative budget is spent, so tapped
   * audio keeps the rest of the daily quota.
   */
  preparation: z.boolean().default(false),
  /** "host" is Leo, EVO's co-host in the review podcasts (owner request, 2026-10-26). */
  voice: z.enum(["evo", "host"]).default("evo"),
  /**
   * The client asks again after the main voice returned nothing believable:
   * generate on the reserve tier directly, a different quota pool, instead
   * of repeating the same refused request (owner test, 2026-12-16).
   */
  reserve: z.boolean().default(false),
});

/** Base64 PCM chunks as samples, for the short-text believability check. */
function base64PcmSamples(chunks: readonly string[]): Float32Array {
  const buffers = chunks.map((chunk) => Buffer.from(chunk, "base64"));
  const total = buffers.reduce((sum, buffer) => sum + buffer.length, 0);
  const samples = new Float32Array(Math.floor(total / 2));
  let offset = 0;
  for (const buffer of buffers) {
    for (let index = 0; index + 1 < buffer.length && offset < samples.length; index += 2) {
      samples[offset] = buffer.readInt16LE(index) / 32768;
      offset += 1;
    }
  }
  return samples;
}

// The Lovable audio gateway needs workspace credits; this project has its own
// Google Gemini key connected, so speech is generated there instead. The
// model and request shape live in src/lib/ttsInteractions.ts (Gemini 3.8 TTS
// on the Interactions API since 2026-12-15; the 2.5 preview it replaced
// shuts down on 2026-12-18).

/**
 * Part of the shared cache's key only, kept from the pre-3.8 request wording.
 * The model is part of the key too, so audio cached from the old model is
 * regenerated once by the new one instead of being served forever. A cached
 * audio that is not a believable reading of its text is ignored and replaced.
 */
const TTS_CACHE_PROMPT_KEY =
  "Say clearly and naturally in English for a Brazilian learner, exactly as written, never translating:";

export const Route = createFileRoute("/api/speech")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let userId: string;
        try {
          userId = await authenticateApiRequest(request);
        } catch (error) {
          return Response.json(
            {
              message:
                error instanceof Response && error.status === 401
                  ? "Please sign in again to use audio."
                  : "Audio is not configured yet.",
            },
            { status: error instanceof Response ? error.status : 500 },
          );
        }
        const apiKey = process.env["LOVABLE_API_KEY"];
        if (!apiKey) {
          return Response.json({ message: "Audio is not configured yet." }, { status: 500 });
        }

        const bodyResult = await request.json().catch(() => null);

        const parsed = requestSchema.safeParse(bodyResult);
        if (!parsed.success) {
          return Response.json({ message: "Choose a valid word to hear." }, { status: 400 });
        }

        const geminiKey = process.env["UDC_MARCELO_S_GOOGLE_GEMINI_KEY_API_KEY"];
        if (!geminiKey) {
          return Response.json({ message: "Audio is not configured yet." }, { status: 500 });
        }

        const voiceName = GEMINI_TTS_VOICES[parsed.data.voice];
        // Shared cache only for audio the client already marks as reusable.
        const cacheKey = parsed.data.cacheable
          ? await ttsCacheKey({
              text: parsed.data.text,
              voice: voiceName,
              model: GEMINI_TTS_MODEL,
              prompt: TTS_CACHE_PROMPT_KEY,
            })
          : null;
        // Speed (user request: EVO starts speaking sooner): the limit reads start
        // now, alongside the cache read, instead of after it.
        const reads = Promise.all([
          loadAiLimit("tts"),
          hashAiRequest(parsed.data.text),
          releaseAbandonedAiUsage(userId, "tts"),
        ]);
        // A cache hit returns before the reads are used; their failure is handled below.
        reads.catch(() => undefined);
        // A cached audio that is not a believable reading of its text (an
        // improvised answer cached before the transcript framing) is not served.
        const believableCached = (cached: string[] | null): cached is string[] =>
          cached !== null &&
          speechPlausibility(parsed.data.text, base64PcmSeconds(cached)) === "ok" &&
          shortSpeechPlausible(parsed.data.text, base64PcmSamples(cached));
        const serveCached = (cached: string[]) => {
          // Cache HIT: no provider call and no AI usage reservation.
          // Counted for Admin IA e Custos (bookkeeping after the answer);
          // browser-cache hits never reach the server and stay uncounted.
          countTtsCacheHit(GEMINI_TTS_MODEL);
          const encoder = new TextEncoder();
          const events =
            cached
              .map((audio) => `data: ${JSON.stringify({ type: "speech.audio.delta", audio })}\n\n`)
              .join("") + `data: ${JSON.stringify({ type: "speech.audio.done" })}\n\n`;
          return new Response(encoder.encode(events), {
            headers: {
              "Content-Type": "text/event-stream",
              "Cache-Control": "private, max-age=31536000, immutable",
              Vary: "Authorization",
              "X-TTS-Cache": "hit",
            },
          });
        };
        if (cacheKey) {
          const startedAt = Date.now();
          const cached = await readTtsCache(cacheKey);
          if (believableCached(cached)) {
            console.log(`[tts-cache] hit ${cacheKey.slice(0, 12)} ${Date.now() - startedAt}ms`);
            return serveCached(cached);
          }
          // The same fixed audio is already being generated for someone else:
          // wait for it to land in the shared cache instead of paying a
          // second provider call for the identical line.
          const inFlight = inFlightTtsByCacheKey.get(cacheKey);
          if (inFlight) {
            await Promise.race([
              inFlight,
              new Promise((resolve) => setTimeout(resolve, TTS_INFLIGHT_WAIT_MS)),
            ]);
            const landed = await readTtsCache(cacheKey);
            if (believableCached(landed)) {
              console.log(
                `[tts-cache] hit after in-flight wait ${cacheKey.slice(0, 12)} ${Date.now() - startedAt}ms`,
              );
              return serveCached(landed);
            }
          }
          console.log(`[tts-cache] miss ${cacheKey.slice(0, 12)}`);
        }
        // Speculative preparation never generates: a miss answers at once,
        // before the quota circuit, the reservation and the provider.
        if (parsed.data.cacheOnly) {
          return new Response(null, { status: 204, headers: { "X-TTS-Cache": "miss" } });
        }

        // Both quota pools exhausted today: refuse at once (the shared cache
        // above already had its chance) instead of reserving usage and
        // waiting on two doomed upstream calls.
        const mainExhausted = dailyQuotaOpen(GEMINI_TTS_MODEL);
        const reserveExhausted = dailyQuotaOpen(GEMINI_TTS_FALLBACK_MODEL);
        if (reserveExhausted && (parsed.data.reserve || mainExhausted)) {
          const reserveUntil = dailyQuotaUntilByModel.get(GEMINI_TTS_FALLBACK_MODEL) ?? 0;
          const mainUntil = dailyQuotaUntilByModel.get(GEMINI_TTS_MODEL) ?? 0;
          const until = parsed.data.reserve ? reserveUntil : Math.min(reserveUntil, mainUntil);
          const retryAfter = ttsQuotaRetryAfterSeconds(until, Date.now());
          return Response.json(
            {
              message: "Your Google audio limit is busy. Please try again in a moment.",
              code: TTS_DAILY_LIMIT_CODE,
            },
            { status: 429, headers: { "Retry-After": String(retryAfter) } },
          );
        }

        // A main model whose daily quota is exhausted is skipped outright:
        // the reserve pool answers directly instead of after a failed call.
        const firstModel =
          parsed.data.reserve || mainExhausted ? GEMINI_TTS_FALLBACK_MODEL : GEMINI_TTS_MODEL;
        // Speculative preparation past today's cap generates nothing: it
        // answers like a cache miss (204, before reservation and provider)
        // and the student's tap, which is not preparation, still generates.
        if (parsed.data.preparation && !ttsSpeculativeAllowed(generatedToday(firstModel))) {
          return new Response(null, {
            status: 204,
            headers: { "X-TTS-Quota": "speculative-cap" },
          });
        }

        // The voice request starts while the reservation is checked (the voice
        // model is the slow part, about 3 s to the first sound); a refused
        // reservation cancels it before any audio is produced.
        const upstreamController = new AbortController();
        let releaseInFlight: (() => void) | null = null;
        if (cacheKey && !inFlightTtsByCacheKey.has(cacheKey)) {
          let resolveInFlight: () => void = () => undefined;
          const inFlight = new Promise<void>((resolve) => {
            resolveInFlight = resolve;
          });
          inFlightTtsByCacheKey.set(cacheKey, inFlight);
          releaseInFlight = () => {
            if (inFlightTtsByCacheKey.get(cacheKey) === inFlight)
              inFlightTtsByCacheKey.delete(cacheKey);
            resolveInFlight();
          };
        }
        const startUpstream = (model: string) => {
          countGeneration(model);
          return fetch(
            "https://connector-gateway.lovable.dev/udc_marcelo_s_google_gemini_key/v1beta/interactions",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${apiKey}`,
                "X-Connection-Api-Key": geminiKey,
                "Content-Type": "application/json",
              },
              body: ttsInteractionBody(model, parsed.data.text, voiceName),
              signal: upstreamController.signal,
            },
          ).catch((error: unknown) => (error instanceof Error ? error : new Error(String(error))));
        };
        const upstreamRequest = startUpstream(firstModel);

        let ticket;
        try {
          const [limit, requestHash] = await reads;
          // Waits a few seconds for the previous audio's record to close
          // instead of refusing at once (user report, 2026-10-23).
          ticket = await reserveAiUsageWithWait({
            userId,
            operation: "tts",
            model: GEMINI_TTS_MODEL,
            requestHash,
            limit,
            abandonedReleased: true,
          });
        } catch (error) {
          releaseInFlight?.();
          upstreamController.abort();
          const headers = new Headers();
          if (error instanceof AiUsageError && error.retryAfter)
            headers.set("Retry-After", String(error.retryAfter));
          return Response.json(
            {
              message: error instanceof Error ? error.message : "Audio is temporarily unavailable.",
              // "concurrent_limit" and "rate_limit" pass in a few seconds; the
              // browser asks again instead of pausing every voice request.
              ...(error instanceof AiUsageError ? { code: error.code } : {}),
            },
            { status: error instanceof AiUsageError ? error.status : 503, headers },
          );
        }

        let upstream = await upstreamRequest;
        // Reserve tier (2026-12-15 audit: the old TTS had a single model, so a
        // provider failure meant no audio at all): a busy or failing Flash is
        // asked once more on Flash-Lite, same voices, before the student sees
        // an error. The reservation above already covers this one request.
        let lastModel = firstModel;
        if (
          firstModel === GEMINI_TTS_MODEL &&
          (upstream instanceof Error ||
            (!upstream.ok && (upstream.status === 429 || upstream.status >= 500)))
        ) {
          console.error(
            `[speech] tts ${GEMINI_TTS_MODEL} failed [${
              upstream instanceof Error ? "unreachable" : upstream.status
            }]; trying ${GEMINI_TTS_FALLBACK_MODEL}`,
          );
          if (!(upstream instanceof Error)) {
            const detail = await upstream.text().catch(() => "");
            // Remember an exhausted daily quota so later requests skip this
            // model instead of paying the same doomed call again.
            if (upstream.status === 429 && isTtsDailyQuotaError(detail))
              markDailyQuotaExhausted(GEMINI_TTS_MODEL);
          }
          lastModel = GEMINI_TTS_FALLBACK_MODEL;
          upstream = await startUpstream(GEMINI_TTS_FALLBACK_MODEL);
        }
        if (upstream instanceof Error) {
          releaseInFlight?.();
          console.error(`[speech] tts upstream unreachable: ${upstream.message}`);
          await finishAiUsage(ticket, {
            success: false,
            errorCode: "gemini_unreachable",
            errorMessage: "TTS upstream unreachable",
          });
          return Response.json(
            { message: "Audio generation failed. Please try again in a moment." },
            { status: 503 },
          );
        }

        if (!upstream.ok || !upstream.body) {
          releaseInFlight?.();
          const raw = await upstream.text().catch(() => "");
          // Log the provider detail server-side only; the client gets a generic
          // message so no provider internals are ever exposed.
          console.error(`[speech] tts upstream failed [${upstream.status}]: ${raw.slice(0, 300)}`);
          const dailyQuota = upstream.status === 429 && isTtsDailyQuotaError(raw);
          if (dailyQuota)
            markDailyQuotaExhausted(lastModel);
          const responseHeaders = new Headers();
          if (upstream.status === 429) {
            const retryAfter = dailyQuota
              ? String(TTS_DAILY_QUOTA_CIRCUIT_MS / 1000)
              : (upstream.headers.get("Retry-After") ?? "60");
            responseHeaders.set("Retry-After", retryAfter);
          }
          await finishAiUsage(ticket, {
            success: false,
            errorCode: `gemini_${upstream.status}`,
            errorMessage: "TTS upstream failed",
          });
          return Response.json(
            {
              message:
                upstream.status === 429
                  ? "Your Google audio limit is busy. Please try again in a moment."
                  : "Audio generation failed. Please try again in a moment.",
              // A daily quota does not pass in seconds: the browser falls
              // back at once instead of retrying the same refusal.
              ...(dailyQuota ? { code: TTS_DAILY_LIMIT_CODE } : {}),
            },
            { status: upstream.status, headers: responseHeaders },
          );
        }

        const decoder = new TextDecoder();
        const encoder = new TextEncoder();
        let pending = "";
        let sentAudio = false;
        let firstAudioAt = 0;
        const audioChunks: string[] = [];
        // Gemini sends the token counts with the stream (the last event carries
        // the totals); they price the call (user request: measure TTS cost).
        let usage: GeminiUsageMetadata | undefined;
        // Seconds of audio sent so far, against what a reading of this text can last.
        let audioSeconds = 0;
        const maxSeconds = maxSpeechSeconds(parsed.data.text);
        let refused = false;
        let settled = false;
        // Closing the usage record exactly once keeps the "one request at a
        // time" guard from staying locked when the listener stops the audio.
        const settle = async (success: boolean, errorCode?: string, errorMessage?: string) => {
          if (settled) return;
          settled = true;
          releaseInFlight?.();
          await finishAiUsage(ticket, {
            success,
            ...(geminiUsageTokens(usage) ?? {}),
            ...(firstAudioAt ? { firstChunkAt: firstAudioAt } : {}),
            ...(errorCode ? { errorCode, errorMessage: errorMessage ?? errorCode } : {}),
          });
        };
        // `cancel` runs when the listener stops the audio; it is part of the
        // stream spec but missing from the bundled DOM types.
        const transformer: Transformer<Uint8Array, Uint8Array> & {
          cancel?: () => Promise<void>;
        } = {
          transform(chunk, controller) {
            if (refused) return;
            pending += decoder.decode(chunk, { stream: true });
            const events = pending.split(/\r?\n\r?\n/);
            pending = events.pop() ?? "";
            for (const event of events) {
              for (const line of event.split(/\r?\n/)) {
                if (!line.startsWith("data:")) continue;
                try {
                  const parsedEvent = parseTtsStreamEvent(line.slice(5).trim());
                  if (parsedEvent.usage) usage = parsedEvent.usage;
                  const audio = parsedEvent.audio;
                  if (audio) {
                    // Time to the first sound: what the listener actually waits for.
                    if (!sentAudio) firstAudioAt = Date.now();
                    sentAudio = true;
                    audioSeconds += base64PcmSeconds([audio]);
                    if (audioSeconds > maxSeconds) {
                      // The model is improvising instead of reading: stop it,
                      // keep nothing and let the browser ask again.
                      refused = true;
                      upstreamController.abort();
                      console.error("[speech] tts audio longer than its text allows; discarded");
                      controller.enqueue(
                        encoder.encode(
                          `data: ${JSON.stringify({
                            type: "speech.audio.error",
                            message: "The voice did not read this line correctly.",
                          })}\n\n`,
                        ),
                      );
                      void settle(false, "runaway_audio", "Audio longer than its text allows");
                      controller.terminate();
                      return;
                    }
                    audioChunks.push(audio);
                    controller.enqueue(
                      encoder.encode(
                        `data: ${JSON.stringify({ type: "speech.audio.delta", audio })}\n\n`,
                      ),
                    );
                  }
                } catch {
                  // Ignore provider keep-alives and metadata-only events.
                }
              }
            }
          },
          async flush(controller) {
            if (refused) return;
            // A few words in place of a whole line are not its reading either.
            const tooShort =
              sentAudio && speechPlausibility(parsed.data.text, audioSeconds) === "too_short";
            // A repeated word or a neighbouring line is not this text's
            // reading either, however believable its duration (owner test,
            // 2026-12-16): it is refused and never enters the shared cache.
            const repeated =
              sentAudio &&
              !tooShort &&
              !shortSpeechPlausible(parsed.data.text, base64PcmSamples(audioChunks));
            const good = sentAudio && !tooShort && !repeated;
            // Only a fully streamed, believable audio is stored (never errors or cancelled audio).
            if (good && cacheKey) await writeTtsCache(cacheKey, audioChunks);
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify(
                  good
                    ? { type: "speech.audio.done" }
                    : {
                        type: "speech.audio.error",
                        message:
                          tooShort || repeated
                            ? "The voice did not read this line correctly."
                            : "The audio service returned no sound.",
                      },
                )}\n\n`,
              ),
            );
            await settle(
              good,
              good ? undefined : tooShort || repeated ? "short_audio" : "empty_audio",
              good ? undefined : "The audio service returned no believable sound.",
            );
          },
          async cancel() {
            // The listener stopped the audio: end the attempt instead of
            // leaving the record open.
            await settle(sentAudio, sentAudio ? undefined : "cancelled", "Playback was stopped");
          },
        };
        const stream = upstream.body.pipeThrough(new TransformStream(transformer));
        // A listener who leaves before the stream is read never reaches cancel():
        // the record stayed open for 30 s and held one of the two voice slots.
        request.signal.addEventListener(
          "abort",
          () => {
            upstreamController.abort();
            void settle(sentAudio, sentAudio ? undefined : "cancelled", "Playback was stopped");
          },
          { once: true },
        );

        return new Response(stream, {
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": parsed.data.cacheable
              ? "private, max-age=31536000, immutable"
              : "no-store",
            Vary: "Authorization",
          },
        });
      },
    },
  },
});
