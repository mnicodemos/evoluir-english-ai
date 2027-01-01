import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { splitForFirstAudio } from "@/lib/speechChunks";
import {
  SPEECH_SAMPLE_RATE,
  shortSpeechPlausible,
  speechPlausibility,
  speechRequestText,
} from "@/lib/speechPlausibility";
import { readStorage } from "@/lib/safeStorage";
import { reportStudentError } from "@/lib/studentErrorLog";
import { VOICE_RATE_LIMIT_CODE, VOICE_RATE_LIMIT_RECOVERED_CODE } from "@/lib/studentErrors";
import { TTS_DAILY_LIMIT_CODE, TTS_DAILY_QUOTA_CIRCUIT_MS } from "@/lib/ttsQuota";
import {
  SpeechBusyError,
  voiceBusyMessage,
  voiceBusyWaitSeconds,
  voiceLimitPauseMs,
  voiceLimitRetryWaitMs,
} from "@/lib/voiceBusy";

export { SpeechBusyError };

/** The busy notice with the time left, in the language on screen. */
function speechBusyError(): SpeechBusyError {
  const seconds = voiceBusyWaitSeconds(aiSpeechUnavailableUntil, Date.now());
  const lang = readStorage("evoluir-ui-lang") === "en" ? "en" : "pt";
  return new SpeechBusyError(voiceBusyMessage(seconds, lang), seconds);
}

/**
 * The device's own voice is reading in EVO's place because her voice reached
 * its per-minute limit: say so once, with the wait, on whatever screen this is.
 * The exercise goes on; nothing is blocked.
 */
function announceVoiceBusy(error: unknown) {
  if (error instanceof SpeechBusyError) {
    toast.info(error.message, { id: "voice-busy", duration: 8000 });
    return;
  }
  // Any other failure that sends playback to the device voice is explained
  // too: silent fallback read as mute vocabulary/flashcards in the owner
  // test of 2026-12-17.
  const lang = readStorage("evoluir-ui-lang") === "en" ? "en" : "pt";
  toast.info(
    lang === "en"
      ? "EVO's voice is unavailable right now; your device voice will read it."
      : "A voz da EVO está indisponível agora; a voz do seu aparelho vai ler.",
    { id: "voice-fallback", duration: 8000 },
  );
}

/** Seconds until new audio can be asked again; 0 when the voice is free. */
export function speechBusySeconds(): number {
  return Date.now() < aiSpeechUnavailableUntil
    ? voiceBusyWaitSeconds(aiSpeechUnavailableUntil, Date.now())
    : 0;
}

const BROWSER_VOICE_PROFILE = {
  pitch: 1,
  rate: 0.95,
  preferredNames: ["samantha", "victoria", "zira", "female"],
};

const SPEECH_CACHE_NAME = "evoluir-static-speech-v1";
const SPEECH_FORMAT_VERSION = "pcm24-kore-095-v1";

export type SpeechOptions = {
  cache?: "memory" | "persistent";
  /**
   * Playback speed applied to the generated audio (1 = natural speed).
   * Used to slow the voice down for lower CEFR levels without changing the
   * audio provider or the cached audio itself.
   */
  rate?: number;
  /**
   * false: never fall back to the browser's own voice; the call fails instead,
   * so a two-voice dialogue (lesson audio) never switches to a robotic voice.
   */
  browserFallback?: boolean;
  /** Called once, when the first sound of this text is scheduled to play. */
  onStart?: () => void;
  /**
   * Called when EVO's voice is unavailable and the device's own voice reads
   * the text (or its remainder) instead, so the screen can say so.
   */
  onFallback?: () => void;
  /** EVO (default) or Leo, her co-host in the review podcasts. */
  voice?: SpeechVoice;
  /**
   * The student explicitly asked again after a failure (the lesson's retry
   * button): bypass the short-text failure pause below instead of refusing
   * at once.
   */
  force?: boolean;
};

export type SpeechVoice = "evo" | "host";

let audioContext: AudioContext | null = null;
const activeSources = new Set<AudioBufferSourceNode>();
let activeUtterance: SpeechSynthesisUtterance | null = null;
let playRequest = 0;
let aiSpeechUnavailableUntil = 0;

/** Live audio requests, so stopping the voice also stops generating it. */
const abortControllers = new Set<AbortController>();

const audioCache = new Map<string, Float32Array>();
/**
 * One request per audio at a time, shared by everyone who asks for it while it
 * is being generated (a second tap, the line prepared ahead and then played).
 * It is stopped only when nobody is waiting for it any more.
 */
type PendingAudio = {
  promise: Promise<Float32Array>;
  controller: AbortController;
  listeners: number;
};
const pendingAudio = new Map<string, PendingAudio>();
/**
 * Short audio that just failed (a flashcard or vocabulary word while the
 * voice is limited) is not asked of the provider again for a few seconds:
 * repeated taps used to burn the same limited quota and wait the same wait
 * each time (owner test, 2026-12-16). The screen falls back at once — the
 * device voice where allowed, the written answer where it is not — and an
 * explicit retry (force) still goes through.
 */
const shortFailureUntil = new Map<string, number>();
export const SPEECH_SHORT_FAILURE_PAUSE_MS = 20_000;
/** After the last listener leaves, a moment for a new tap on the same audio to join. */
const SPEECH_REJOIN_GRACE_MS = 400;

/**
 * Every wait for the voice is bounded (owner report, 2026-12-15: the lesson
 * audio sat on "Preparando o áudio desta fala…" and a flashcard on "Tocando…"
 * for minutes, so the quiz never unlocked). A stream that sends only
 * keep-alives, a fetch that never answers, or a session read that hangs now
 * fails in seconds and the screen shows its error path (the flashcard rating
 * unlocks from the written answer; the lesson offers continuing without
 * audio) instead of waiting forever.
 */
export const SPEECH_SESSION_MS = 3_000;
export const SPEECH_FIRST_AUDIO_MS = 6_000;
/** A stalled audio stream is dropped after this long without new sound. */
export const SPEECH_STALL_MS = 6_000;
export const SPEECH_TOTAL_MS = 12_000;
/**
 * One budget for the whole request, retries and pauses included (owner
 * retest, 2026-12-15: two 45 s streams back to back still left the lesson
 * line on "Preparando o áudio desta fala…" for about 100 s before the error
 * path). A retry only starts when a useful first-sound window still fits,
 * so the screen always reaches its fallback — browser voice where allowed,
 * the written answer / Continue without audio where it is not — in seconds.
 */
export const SPEECH_REQUEST_MS = 14_000;

export type SpeechDeadlines = {
  firstAudioMs: number;
  totalMs: number;
  requestMs: number;
  /** Longest silence between sounds before the stream is given up on. */
  stallMs: number;
};

/**
 * Deadlines grow with the line (owner test, 2026-12-15: the C2 lesson's last
 * lines are long theoretical sentences, and the flat 6 s first-sound / 12 s
 * stream / 14 s request budget cut their generation off, so the audio failed
 * on every retry and the quiz stayed locked). Short lines keep the fast
 * fallback above; a long block gets time proportional to its length, capped
 * so a dead voice still reaches the error path.
 */
export function speechDeadlinesFor(text: string): SpeechDeadlines {
  const extra = Math.max(0, text.trim().length - 120);
  const firstAudioMs = Math.min(18_000, SPEECH_FIRST_AUDIO_MS + extra * 30);
  const totalMs = Math.min(40_000, SPEECH_TOTAL_MS + extra * 70);
  // A long line's generation also pauses longer between sounds (owner test,
  // 2026-12-16: the C2 lesson's final lines failed on every retry); the flat
  // 6 s stall cut streams that were still being generated.
  const stallMs = Math.min(12_000, SPEECH_STALL_MS + extra * 20);
  return { firstAudioMs, totalMs, requestMs: Math.min(45_000, totalMs + 2_000), stallMs };
}

/** Milliseconds left in the whole-request budget; <= 0 means it is spent. */
export function speechRequestRemainingMs(
  startedAt: number,
  now: number,
  requestMs: number = SPEECH_REQUEST_MS,
): number {
  return startedAt + requestMs - now;
}

/** A retry fits only if, after its pause, a first sound could still arrive. */
export function speechRetryFits(
  startedAt: number,
  now: number,
  pauseMs: number,
  deadlines: SpeechDeadlines = speechDeadlinesFor(""),
): boolean {
  return (
    speechRequestRemainingMs(startedAt, now, deadlines.requestMs) > pauseMs + deadlines.firstAudioMs
  );
}

/** The voice did not answer in time; retrying the same request is pointless. */
export class SpeechTimeoutError extends Error {
  constructor() {
    super("Audio stopped arriving.");
  }
}

/**
 * A cache-only preparation found no saved audio. Not a failure: nothing was
 * generated, no quota was spent, and the tap itself will generate and cache
 * the audio when the student actually asks to hear it.
 */
export class SpeechCacheMissError extends Error {
  constructor() {
    super("No saved audio for this text yet.");
  }
}

/**
 * A preparation that just failed (or found no saved audio) is not repeated
 * for a while: screens remount and batches reload, and each repeat used to
 * ask the voice service again for audio nobody had tapped yet (owner
 * request, 2026-12-17: cache fixed audios, cut test calls).
 */
export const SPEECH_PREPARATION_BACKOFF_MS = 60_000;
export function preparationBackoffActive(untilMs: number, nowMs: number): boolean {
  return nowMs < untilMs;
}

/**
 * Milliseconds left before a speech stream is given up on: the first sound
 * must arrive within SPEECH_FIRST_AUDIO_MS, later sound within
 * SPEECH_STALL_MS of the previous sound (keep-alives do not extend it), and
 * the whole stream within SPEECH_TOTAL_MS. <= 0 means the wait is over.
 */
export function speechStreamWaitMs(
  startedAt: number,
  lastAudioAt: number | null,
  now: number,
  deadlines: SpeechDeadlines = speechDeadlinesFor(""),
): number {
  const soundDeadline =
    lastAudioAt === null ? startedAt + deadlines.firstAudioMs : lastAudioAt + deadlines.stallMs;
  return Math.min(soundDeadline, startedAt + deadlines.totalMs) - now;
}

/** The voice's per-minute limit answered: asked again once before the pause. */
class SpeechLimitHit extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterSeconds: number,
    readonly code = "",
  ) {
    super(message);
  }
}

function abortError() {
  return new DOMException("Audio request stopped.", "AbortError");
}

/** Waits for a shared audio request; leaving never stops it for the others. */
function joinPendingAudio(
  key: string,
  entry: PendingAudio,
  signal?: AbortSignal,
): Promise<Float32Array> {
  entry.listeners += 1;
  if (!signal) return entry.promise;
  return new Promise<Float32Array>((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener("abort", onAbort);
      entry.listeners -= 1;
      reject(abortError());
      setTimeout(() => {
        if (entry.listeners <= 0 && pendingAudio.get(key) === entry) entry.controller.abort();
      }, SPEECH_REJOIN_GRACE_MS);
    };
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort);
    entry.promise.then(
      (samples) => {
        signal.removeEventListener("abort", onAbort);
        resolve(samples);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error instanceof Error ? error : new Error("Audio failed."));
      },
    );
  });
}

function pcmBytesToSamples(pcm: Uint8Array): Float32Array {
  const sampleCount = Math.floor(pcm.byteLength / 2);
  const view = new DataView(pcm.buffer, pcm.byteOffset, sampleCount * 2);
  const samples = new Float32Array(sampleCount);
  for (let index = 0; index < sampleCount; index += 1) {
    samples[index] = view.getInt16(index * 2, true) / 32768;
  }
  return samples;
}

async function speechCacheRequest(value: string) {
  const input = new TextEncoder().encode(
    `${SPEECH_FORMAT_VERSION}:${value.trim().toLocaleLowerCase("en-US")}`,
  );
  const digest = await crypto.subtle.digest("SHA-256", input);
  const hash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return new Request(`${window.location.origin}/__speech-cache__/${hash}`);
}

async function readPersistentSpeech(value: string): Promise<Float32Array | null> {
  if (!("caches" in window) || !crypto.subtle) return null;
  try {
    const cache = await caches.open(SPEECH_CACHE_NAME);
    const response = await cache.match(await speechCacheRequest(value));
    if (!response) return null;
    const samples = pcmBytesToSamples(new Uint8Array(await response.arrayBuffer()));
    // Audio saved before the voice was made to read its line word for word may
    // be the model's own improvised answer: it is dropped and asked again.
    return speechPlausibility(value, samples.length / SPEECH_SAMPLE_RATE) === "ok" &&
      shortSpeechPlausible(value, samples)
      ? samples
      : null;
  } catch {
    return null;
  }
}

async function writePersistentSpeech(value: string, chunks: Uint8Array[]) {
  if (!("caches" in window) || !crypto.subtle) return;
  try {
    const blob = new Blob(
      chunks.map((chunk) => chunk.slice()),
      { type: "audio/L16;rate=24000;channels=1" },
    );
    const cache = await caches.open(SPEECH_CACHE_NAME);
    await cache.put(
      await speechCacheRequest(value),
      new Response(blob, {
        headers: {
          "Content-Type": blob.type,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      }),
    );
  } catch {
    // Private browsing and storage quotas can disable Cache API writes.
  }
}

function decodeBase64(value: string): Uint8Array {
  const binary = window.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function stopCurrentAudio() {
  for (const source of activeSources) {
    try {
      source.stop();
    } catch {
      // A source that already finished cannot be stopped again.
    }
  }
  activeSources.clear();
}

/** Interrupts anything currently being spoken so the user can talk instead. */
export function stopSpeaking() {
  playRequest += 1;
  stopCurrentAudio();
  for (const controller of abortControllers) controller.abort();
  abortControllers.clear();
  activeUtterance = null;
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}

function mergePcmChunks(chunks: Uint8Array[]): Float32Array {
  const byteLength = chunks.reduce((total, chunk) => total + chunk.length, 0);
  if (byteLength < 2) throw new Error("The audio service returned no playable sound.");

  const pcm = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    pcm.set(chunk, offset);
    offset += chunk.length;
  }

  return pcmBytesToSamples(pcm);
}

/** An /api/speech answer that was not audio, with its HTTP status. */
class SpeechHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** The server's reason, e.g. "concurrent_limit" (another audio still closing). */
    readonly code = "",
  ) {
    super(message);
  }
}

/** Refusals that pass in a few seconds: the previous audio is closing. */
const PASSING_REFUSALS = new Set(["concurrent_limit", "rate_limit"]);

/**
 * Part of a text was spoken and the rest could not be: `remaining` is what the
 * listener has not heard yet, so a retry never repeats the part already played.
 */
export class SpeechPartialError extends Error {
  constructor(
    message: string,
    readonly remaining: string,
  ) {
    super(message);
  }
}

async function requestSpeech(
  value: string,
  onChunk?: (chunk: Uint8Array) => void,
  cacheMode: SpeechOptions["cache"] = "memory",
  signal?: AbortSignal,
  voice: SpeechVoice = "evo",
  /** The audio streamed so far was refused and is being asked again: discard it. */
  onReset?: () => void,
  opts: {
    force?: boolean | undefined;
    preparation?: boolean;
    /** Prepared ahead of any tap: the server may refuse to generate it
     * once today's speculative budget is spent (the tap still generates). */
    speculative?: boolean;
    cacheOnly?: boolean | undefined;
  } = {},
): Promise<Float32Array> {
  // Each voice keeps its own audio of the same text; EVO's keys stay as before.
  const storeKey = voice === "evo" ? value : `${voice}::${value}`;
  const cacheKey = storeKey.toLocaleLowerCase("en-US");
  const cached = audioCache.get(cacheKey);
  if (cached) return cached;

  if (cacheMode === "persistent") {
    const persisted = await readPersistentSpeech(storeKey);
    if (persisted) {
      audioCache.set(cacheKey, persisted);
      return persisted;
    }
  }

  // Reusable audio still asks during the busy pause: the shared server
  // cache may already hold it, and a hit costs no quota at all (Admin
  // audit 2026-12-17: saved audio was refused together with new audio).
  if (cacheMode !== "persistent" && Date.now() < aiSpeechUnavailableUntil) {
    throw speechBusyError();
  }
  if (
    !opts.force &&
    !opts.cacheOnly &&
    value.length <= 60 &&
    Date.now() < (shortFailureUntil.get(cacheKey) ?? 0)
  ) {
    throw speechBusyError();
  }

  // A cache-only lookup can finish with 204 even while the voice is healthy.
  // Never let playback inherit that miss (or its wait): a tap must be able
  // to generate. Both modes still share successful audio through audioCache.
  const pendingKey = opts.cacheOnly ? `cache-only::${cacheKey}` : cacheKey;
  const existing = pendingAudio.get(pendingKey);
  if (existing) return joinPendingAudio(pendingKey, existing, signal);
  if (signal?.aborted) throw abortError();

  // The request belongs to the audio, not to whoever asked first: it goes on
  // while anyone is still waiting for it.
  const requestController = new AbortController();
  const requestSignal = requestController.signal;
  const requestStartedAt = Date.now();
  const deadlines = speechDeadlinesFor(value);

  // One stream from /api/speech. The voice model now and then answers with no
  // sound at all (about 1 in 10 in the Admin alerts); that answer is asked
  // again once, before the student sees an error.
  const fetchOnce = async (reserve = false) => {
    const remainingMs = speechRequestRemainingMs(requestStartedAt, Date.now(), deadlines.requestMs);
    if (remainingMs <= 0) throw new SpeechTimeoutError();
    let sessionTimer: ReturnType<typeof setTimeout> | undefined;
    const { data } = await Promise.race([
      supabase.auth.getSession(),
      new Promise<never>((_, reject) => {
        sessionTimer = setTimeout(
          () => reject(new SpeechTimeoutError()),
          Math.min(SPEECH_SESSION_MS, remainingMs),
        );
      }),
    ]).finally(() => clearTimeout(sessionTimer));
    const token = data.session?.access_token;
    if (!token) throw new Error("Please sign in again to use audio.");

    // The whole answer (headers and stream) shares one deadline, so a fetch
    // that never starts answering cannot hang the screen either.
    const startedAt = Date.now();
    let lastAudioAt: number | null = null;
    let timedOut = false;
    const fetchController = new AbortController();
    const onRequestAbort = () => fetchController.abort();
    if (requestSignal.aborted) fetchController.abort();
    else requestSignal.addEventListener("abort", onRequestAbort, { once: true });
    const deadlineTimer = setTimeout(
      () => {
        timedOut = true;
        fetchController.abort();
      },
      Math.min(
        deadlines.totalMs,
        Math.max(0, speechRequestRemainingMs(requestStartedAt, Date.now(), deadlines.requestMs)),
      ),
    );
    try {
      return await fetchStream(
        startedAt,
        () => lastAudioAt,
        (at) => (lastAudioAt = at),
        token,
        fetchController.signal,
        reserve,
      );
    } catch (error) {
      if (timedOut) throw new SpeechTimeoutError();
      throw error;
    } finally {
      clearTimeout(deadlineTimer);
      requestSignal.removeEventListener("abort", onRequestAbort);
    }
  };

  const fetchStream = async (
    startedAt: number,
    lastAudioAt: () => number | null,
    markAudio: (at: number) => void,
    token: string,
    signal: AbortSignal,
    reserve = false,
  ) => {
    const response = await fetch("/api/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: value,
        cacheable: cacheMode === "persistent",
        ...(opts.cacheOnly ? { cacheOnly: true } : {}),
        ...(opts.speculative ? { preparation: true } : {}),
        ...(voice === "evo" ? {} : { voice }),
        // Asked again after the main voice returned nothing believable: the
        // reserve tier is a different quota pool, so the retry is not the
        // same refused request repeated (owner test, 2026-12-16).
        ...(reserve ? { reserve: true } : {}),
      }),
      signal,
    });
    // Nothing generated: cache-only miss, or speculative preparation past
    // today's budget. Either way the tap itself generates the audio.
    if (response.status === 204) throw new SpeechCacheMissError();
    if (!response.ok || !response.body) {
      const body = (await response.json().catch(() => null)) as {
        message?: string;
        code?: string;
      } | null;
      const passing = PASSING_REFUSALS.has(body?.code ?? "");
      // Only a real limit (429) pauses every voice request. A passing provider
      // error (5xx, about 1 in 40 in the Admin, 2026-10-30) used to block all
      // audio for a minute, so the lesson audio stalled or turned robotic; it is
      // now asked again once (below), and a Retry-After it sends is respected.
      const retryAfter = Number(response.headers.get("Retry-After"));
      // A "one at a time" or "too quickly" refusal is about this one request:
      // it is asked again below and never pauses every other voice request
      // (it used to silence all audio for up to a minute, 2026-12-11).
      if (!passing && (response.status === 429 || (response.status >= 500 && retryAfter > 0))) {
        throw new SpeechLimitHit(
          body?.message ?? `Audio failed (${response.status}).`,
          response.status,
          Number.isFinite(retryAfter) ? retryAfter : 0,
          body?.code ?? "",
        );
      }
      throw new SpeechHttpError(
        body?.message ?? `Audio failed (${response.status}).`,
        response.status,
        body?.code ?? "",
      );
    }

    let buffer = "";
    const chunks: Uint8Array[] = [];
    let streamError = "";
    const consumeEvent = (event: string) => {
      for (const line of event.split(/\r?\n/)) {
        if (!line.startsWith("data:")) continue;
        try {
          const payload = JSON.parse(line.slice(5).trim()) as {
            type?: string;
            audio?: string;
            message?: string;
          };
          if (payload.type === "speech.audio.delta" && payload.audio) {
            markAudio(Date.now());
            const decoded = decodeBase64(payload.audio);
            chunks.push(decoded);
            onChunk?.(decoded);
          }
          if (payload.type === "speech.audio.error")
            streamError = payload.message ?? "Audio generation failed.";
        } catch {
          // Ignore keep-alives and non-audio events.
        }
      }
    };

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    while (true) {
      // Keep-alives do not count as sound: the wait is measured from the last
      // audio delta (or the start, for the first one), never from the last
      // chunk of any kind.
      const waitMs = speechStreamWaitMs(startedAt, lastAudioAt(), Date.now(), deadlines);
      if (waitMs <= 0) {
        void reader.cancel().catch(() => undefined);
        throw new SpeechTimeoutError();
      }
      let stallTimer: ReturnType<typeof setTimeout> | undefined;
      const stalled = new Promise<never>((_, reject) => {
        stallTimer = setTimeout(() => {
          void reader.cancel().catch(() => undefined);
          reject(new SpeechTimeoutError());
        }, waitMs);
      });
      const { value: chunk, done } = await Promise.race([reader.read(), stalled]).finally(() =>
        clearTimeout(stallTimer),
      );
      if (done) break;
      buffer += chunk;
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? "";
      events.forEach(consumeEvent);
    }
    if (buffer.trim()) consumeEvent(buffer);
    return { chunks, streamError };
  };

  const wait = (ms: number) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        requestSignal.removeEventListener("abort", stop);
        resolve();
      }, ms);
      const stop = () => {
        clearTimeout(timer);
        reject(abortError());
      };
      requestSignal.addEventListener("abort", stop, { once: true });
    });

  // The limit was reached again right after the automatic retry: only now new
  // audio pauses and the student reads the notice. Every time is recorded with
  // the screen, level and plan, so the owner can size the voice key's plan.
  const limitReached = (hit: SpeechLimitHit) => {
    // A daily quota stays gone for hours, not seconds: pause new audio for
    // the circuit window (saved/shared audio still plays, above) instead of
    // re-asking the same refusal every 20 s.
    let pauseMs = voiceLimitPauseMs(hit.retryAfterSeconds);
    if (hit.code === TTS_DAILY_LIMIT_CODE) pauseMs = TTS_DAILY_QUOTA_CIRCUIT_MS;
    aiSpeechUnavailableUntil = Date.now() + pauseMs;
    reportStudentError({
      area: "Voz",
      action: "Limite por minuto da voz (aviso mostrado)",
      cause: hit.message,
      status: hit.status,
      code: VOICE_RATE_LIMIT_CODE,
    });
    return speechBusyError();
  };

  const request = (async () => {
    // One fetch with its passing-failure retries: the provider limit is asked
    // again once after its hint; a passing refusal (the previous audio still
    // closing, a provider 5xx) backs off and retries while the whole-request
    // budget still leaves room for a first sound, instead of failing the tap
    // on the first refusal (owner test, 2026-12-16: most flashcard and
    // vocabulary taps found the voice unavailable).
    const fetchWithRetries = async (reserve = false) => {
      let passingRetries = 0;
      for (;;) {
        try {
          return await fetchOnce(reserve);
        } catch (error) {
          if (error instanceof SpeechTimeoutError) throw error;
          if (error instanceof SpeechLimitHit) {
            // The day's quota will not return in seconds: fall back at once.
            if (error.code === TTS_DAILY_LIMIT_CODE) throw limitReached(error);
            const pauseMs = voiceLimitRetryWaitMs(error.retryAfterSeconds);
            if (!speechRetryFits(requestStartedAt, Date.now(), pauseMs, deadlines))
              throw limitReached(error);
            await wait(pauseMs);
            try {
              const recovered = await fetchOnce(reserve);
              reportStudentError({
                area: "Voz",
                action: "Limite por minuto da voz (resolvido na nova tentativa)",
                cause: error.message,
                status: error.status,
                code: VOICE_RATE_LIMIT_RECOVERED_CODE,
              });
              return recovered;
            } catch (again) {
              throw again instanceof SpeechLimitHit ? limitReached(again) : again;
            }
          }
          const passing = error instanceof SpeechHttpError && PASSING_REFUSALS.has(error.code);
          const pauseMs = (passing ? 2_500 : 1_500) * (passingRetries + 1);
          if (
            !(error instanceof SpeechHttpError) ||
            (error.status < 500 && !passing) ||
            passingRetries >= 2 ||
            requestSignal.aborted ||
            Date.now() < aiSpeechUnavailableUntil ||
            !speechRetryFits(requestStartedAt, Date.now(), pauseMs, deadlines)
          )
            throw error;
          passingRetries += 1;
          await wait(pauseMs + Math.floor(Math.random() * 400));
        }
      }
    };

    let { chunks, streamError } = await fetchWithRetries();
    const believable = (candidate: Uint8Array[]) => {
      if (candidate.length === 0) return false;
      let merged: Float32Array;
      try {
        merged = mergePcmChunks(candidate);
      } catch {
        return false;
      }
      return (
        speechPlausibility(value, merged.length / SPEECH_SAMPLE_RATE) === "ok" &&
        shortSpeechPlausible(value, merged)
      );
    };
    // No sound, or audio that is not this text's reading (the server refused
    // it mid-stream, or it holds a repeated word / a neighbouring line): asked
    // once more on the reserve tier, a different quota pool, before the
    // student sees an error.
    if (
      (streamError || !believable(chunks)) &&
      !requestSignal.aborted &&
      speechRetryFits(requestStartedAt, Date.now(), 1_500, deadlines)
    ) {
      await wait(1_500);
      if (chunks.length > 0) onReset?.();
      ({ chunks, streamError } = await fetchWithRetries(true));
    }
    if (streamError) throw new Error(streamError);

    const samples = mergePcmChunks(chunks);
    if (
      speechPlausibility(value, samples.length / SPEECH_SAMPLE_RATE) !== "ok" ||
      !shortSpeechPlausible(value, samples)
    )
      throw new Error("The voice did not read this line correctly.");
    shortFailureUntil.delete(cacheKey);
    audioCache.set(cacheKey, samples);
    // Saved in the background so playback never waits on storage.
    if (cacheMode === "persistent") void writePersistentSpeech(storeKey, chunks);
    return samples;
  })().catch((caught: unknown) => {
    // A limit reached outside the first request (the second try of a refused
    // audio) pauses and is recorded the same way.
    const error = caught instanceof SpeechLimitHit ? limitReached(caught) : caught;
    // A short text that just failed is not asked again for a few seconds
    // (see shortFailureUntil); preparation ahead of playback never poisons
    // the tap that follows it.
    if (
      !opts.preparation &&
      !(error instanceof SpeechCacheMissError) &&
      !requestSignal.aborted &&
      value.length <= 60
    ) {
      shortFailureUntil.set(cacheKey, Date.now() + SPEECH_SHORT_FAILURE_PAUSE_MS);
    }
    // The cause the voice service returned, for the owner's error log. A
    // request the student stopped is not a failure, and the busy limit was
    // recorded when it was reached.
    if (
      !requestSignal.aborted &&
      !(error instanceof SpeechBusyError) &&
      !(error instanceof SpeechCacheMissError)
    ) {
      reportStudentError({
        area: "Voz",
        action: "Gerar áudio da voz",
        cause: error instanceof Error ? error.message : "Audio failed.",
        ...(error instanceof SpeechHttpError
          ? { status: error.status, ...(error.code ? { code: error.code } : {}) }
          : {}),
      });
    }
    throw error;
  });

  const entry: PendingAudio = { promise: request, controller: requestController, listeners: 0 };
  pendingAudio.set(pendingKey, entry);
  // Removed once it settles, whoever is still listening.
  void request.then(
    () => pendingAudio.delete(pendingKey),
    () => pendingAudio.delete(pendingKey),
  );
  return joinPendingAudio(pendingKey, entry, signal);
}

/** Extra time allowed after the expected end before the voice is treated as finished. */
export const PLAYBACK_END_GRACE_MS = 2_500;
/** How long a blocked audio output is given to wake up before the voice call fails. */
export const AUDIO_RESUME_WAIT_MS = 1_500;
/**
 * Resolves once the scheduled sound has played. Waiting only for `onended`
 * froze AI Speaking: that event never fires again for a sound that already
 * ended while its block was being saved, and some phones skip it after the
 * audio is suspended. Polling plus a deadline always lets the next phrase play.
 */
export function waitForPlaybackEnd(
  isDone: () => boolean,
  maxMs: number,
  intervalMs = 200,
): Promise<void> {
  return new Promise((resolve) => {
    if (isDone()) {
      resolve();
      return;
    }
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (isDone() || Date.now() - startedAt >= maxMs) {
        clearInterval(timer);
        resolve();
      }
    }, intervalMs);
  });
}

/** Keeps the playback speed inside a natural, intelligible range. */
function clampRate(rate: number | undefined) {
  if (!rate || !Number.isFinite(rate)) return 1;
  return Math.min(1.2, Math.max(0.6, rate));
}

/** Free browser voice used whenever the audio service is unavailable. */
async function speakWithBrowser(value: string, rate = 1): Promise<void> {
  const synth = window.speechSynthesis;
  if (!synth) throw new Error("Audio playback is not supported by this browser.");

  synth.cancel();
  synth.resume();
  let voices = synth.getVoices();
  if (voices.length === 0) {
    await new Promise<void>((resolve) => {
      const timeout = window.setTimeout(resolve, 500);
      synth.addEventListener(
        "voiceschanged",
        () => {
          window.clearTimeout(timeout);
          resolve();
        },
        { once: true },
      );
    });
    voices = synth.getVoices();
  }

  await new Promise<void>((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(value);
    const profile = BROWSER_VOICE_PROFILE;
    activeUtterance = utterance;
    utterance.lang = "en-US";
    utterance.pitch = profile.pitch;
    utterance.rate = profile.rate * clampRate(rate);
    const englishVoices = voices.filter((candidate) =>
      candidate.lang?.toLowerCase().startsWith("en"),
    );
    if (englishVoices.length === 0) {
      // No English device voice: speaking anyway resolved in silence and
      // the tap looked mute with no explanation (owner test, 2026-12-17).
      // Fail instead, so the screen shows the unavailable-voice notice.
      activeUtterance = null;
      reject(new Error("The audio is unavailable right now. Please try again."));
      return;
    }
    const preferred = englishVoices.find((candidate) => {
      const name = candidate.name.toLowerCase();
      return profile.preferredNames.some((preferredName) => name.includes(preferredName));
    });
    utterance.voice = preferred ?? englishVoices[0] ?? null;

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      activeUtterance = null;
      window.clearInterval(timer);
      resolve();
    };

    let started = false;
    const startedAt = Date.now();
    utterance.onstart = () => {
      started = true;
    };
    utterance.onend = () => {
      // Ending almost at once without ever starting is silence (no device
      // voice actually spoke), not success: it read as mute flashcards and
      // vocabulary with no explanation (owner test, 2026-12-19, C2 11/11).
      if (!started && Date.now() - startedAt < 1_200) {
        settled = true;
        activeUtterance = null;
        window.clearInterval(timer);
        reject(new Error("The audio is unavailable right now. Please try again."));
        return;
      }
      finish();
    };
    utterance.onerror = (event) => {
      if (settled) return;
      const reason = (event as SpeechSynthesisErrorEvent).error;
      // Cancelling or interrupting is a normal stop, not a failure.
      if (!reason || reason === "interrupted" || reason === "canceled") {
        finish();
        return;
      }
      settled = true;
      activeUtterance = null;
      window.clearInterval(timer);
      reject(new Error("Could not play this pronunciation."));
    };

    // Some browsers never fire onend; resolve once the speech queue is idle.
    // A queue stuck "speaking" (a known Chrome hang) is also given up on
    // after the time this text could plausibly take to read aloud.
    const words = value.split(/\s+/).filter(Boolean).length;
    const capMs = Math.min(45_000, Math.max(4_000, 1_500 + (words * 450) / clampRate(rate)));
    const timer = window.setInterval(() => {
      if (!synth.speaking && !synth.pending) {
        // Queue idle without ever starting is silence, not success.
        if (!started && Date.now() - startedAt > 1_200) {
          settled = true;
          activeUtterance = null;
          window.clearInterval(timer);
          reject(new Error("The audio is unavailable right now. Please try again."));
        } else if (started) finish();
      } else if (Date.now() - startedAt >= capMs) {
        synth.cancel();
        finish();
      }
    }, 400) as unknown as number;

    try {
      synth.speak(utterance);
    } catch {
      settled = true;
      activeUtterance = null;
      window.clearInterval(timer);
      reject(new Error("Could not play this pronunciation."));
    }
  });
}

/** Audio being prepared ahead of playback, one request at a time. */
let prepareChain: Promise<unknown> = Promise.resolve();
/** Prevent repeated play/pause actions from queuing the same voice line twice. */
const queuedPreparations = new Set<string>();
/** When each prepared text may be prepared again after a failure or a cache miss. */
const preparationBackoffUntil = new Map<string, number>();

/**
 * Starts preparing the next dialogue line before it is played. Preparation is
 * deliberately limited to the caller's next line: it reuses the same audio
 * request the student would otherwise make at playback time, not extra
 * parallel generations. Duplicate queued lines are ignored, and a failed
 * preparation never poisons the queue for later lines.
 */
export type PrepareSpeechOptions = Pick<SpeechOptions, "cache" | "voice"> & {
  /**
   * Speculative preparation of audio that may never be played (the first
   * vocabulary words): only warm it from the saved/shared cache, never
   * generate. The tap generates and caches it instead.
   */
  cacheOnly?: boolean;
};

export function prepareSpeech(text: string, options: PrepareSpeechOptions = {}) {
  const value = speechRequestText(text ?? "");
  if (!value || typeof window === "undefined" || !window.AudioContext) return;
  // While the voice is in its busy pause, preparation would only be refused
  // and recorded; the tap itself falls back or waits out the pause.
  // Cache-only preparation still runs while the voice is busy: a saved
  // audio costs no quota, and a miss generates nothing.
  if (!options.cacheOnly && speechBusySeconds() > 0) return;
  const voice = options.voice ?? "evo";
  const blocks = splitForFirstAudio(value).filter((block) => {
    const key = `${voice}:${block.toLocaleLowerCase("en-US")}`;
    if (queuedPreparations.has(key)) return false;
    if (preparationBackoffActive(preparationBackoffUntil.get(key) ?? 0, Date.now())) return false;
    queuedPreparations.add(key);
    return true;
  });
  if (blocks.length === 0) return;

  prepareChain = prepareChain
    .catch(() => undefined)
    .then(async () => {
      for (const block of blocks) {
        const key = `${voice}:${block.toLocaleLowerCase("en-US")}`;
        try {
          await requestSpeech(
            block,
            undefined,
            options.cache ?? "memory",
            undefined,
            voice,
            undefined,
            {
              preparation: true,
              speculative: true,
              cacheOnly: options.cacheOnly,
            },
          );
          preparationBackoffUntil.delete(key);
        } catch {
          // Playback will make its normal request if preparation failed;
          // until then the same preparation is not repeated on every mount.
          preparationBackoffUntil.set(key, Date.now() + SPEECH_PREPARATION_BACKOFF_MS);
        } finally {
          queuedPreparations.delete(key);
        }
      }
    });
}

/**
 * Streams clear English pronunciation from the app's authenticated audio route,
 * falling back to the built-in browser voice when the service is unavailable.
 *
 * A long answer is spoken in order, block by block: the short opening block is
 * played as soon as it is ready while the next block is already being prepared,
 * so the student stops waiting for the whole answer to be generated.
 */
export async function speakEnglish(text: string, options: SpeechOptions = {}): Promise<void> {
  const value = speechRequestText(text ?? "");
  // Prime the device voice inside the tap gesture: after the async TTS
  // request the browser may refuse speechSynthesis (no user activation),
  // which read as mute flashcards/vocabulary (owner test 2026-12-18).
  try {
    window.speechSynthesis?.resume();
    window.speechSynthesis?.getVoices();
  } catch {
    /* ignore */
  }
  if (!value || typeof window === "undefined") throw new Error("Choose a word to hear.");

  const rate = clampRate(options.rate);
  const AudioContextClass = window.AudioContext;
  if (!AudioContextClass) return speakWithBrowser(value, rate);
  audioContext ??= new AudioContextClass({ sampleRate: 24000 });
  if (audioContext.state === "suspended") {
    // A browser that blocks sound until the page is tapped leaves resume()
    // waiting forever: the voice then "played" in silence with no message
    // (test report, 2026-12-11). Give it a moment, then say what to do.
    const resumed = audioContext.resume().then(
      () => true,
      () => false,
    );
    const ok = await Promise.race([
      resumed,
      new Promise<boolean>((resolve) =>
        window.setTimeout(() => resolve(false), AUDIO_RESUME_WAIT_MS),
      ),
    ]);
    if (!ok && audioContext.state === "suspended") {
      throw new Error("Your browser is holding the sound. Tap the speaker button to hear it.");
    }
  }
  const context = audioContext;
  const requestId = ++playRequest;
  stopCurrentAudio();
  const controller = new AbortController();
  abortControllers.add(controller);

  const cacheMode = options.cache ?? "memory";
  const blocks = splitForFirstAudio(value);
  let playhead = context.currentTime + 0.05;
  let pendingByte: number | null = null;
  let scheduledAny = false;
  let lastSource: AudioBufferSourceNode | undefined;
  let fallbackRemainder = "";
  let partialFailure: Error | null = null;
  // The sources of the block being streamed, and where it started, so audio
  // the server refuses mid-stream can be taken back before it is asked again.
  let blockSources: AudioBufferSourceNode[] = [];
  let blockStart = playhead;
  const discardBlock = () => {
    for (const source of blockSources) {
      try {
        source.stop();
      } catch {
        // Already finished.
      }
      activeSources.delete(source);
    }
    blockSources = [];
    pendingByte = null;
    playhead = Math.max(blockStart, context.currentTime + 0.02);
  };

  const scheduleSamples = (floats: Float32Array) => {
    if (requestId !== playRequest || floats.length === 0) return;
    const decoded = context.createBuffer(1, floats.length, 24000);
    decoded.getChannelData(0).set(floats);
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = 1.15;
    source.buffer = decoded;
    source.playbackRate.value = rate;
    source.connect(gain);
    gain.connect(context.destination);
    playhead = Math.max(playhead, context.currentTime + 0.02);
    source.onended = () => activeSources.delete(source);
    source.start(playhead);
    playhead += decoded.duration / rate;
    activeSources.add(source);
    blockSources.push(source);
    if (!scheduledAny) options.onStart?.();
    scheduledAny = true;
    lastSource = source;
  };

  const scheduleChunk = (incoming: Uint8Array) => {
    if (requestId !== playRequest) return;
    let bytes = incoming;
    if (pendingByte !== null) {
      const joined = new Uint8Array(incoming.length + 1);
      joined[0] = pendingByte;
      joined.set(incoming, 1);
      bytes = joined;
      pendingByte = null;
    }
    if (bytes.length % 2 !== 0) {
      pendingByte = bytes[bytes.length - 1] ?? null;
      bytes = bytes.slice(0, -1);
    }
    if (bytes.length === 0) return;
    scheduleSamples(pcmBytesToSamples(bytes));
  };

  try {
    let prefetched: Promise<Float32Array> | null = null;
    for (let index = 0; index < blocks.length; index += 1) {
      const block = blocks[index]!;
      let streamedThisBlock = false;
      blockSources = [];
      blockStart = playhead;
      const onChunk = (chunk: Uint8Array) => {
        streamedThisBlock = true;
        scheduleChunk(chunk);
      };
      let samples: Float32Array;
      try {
        // A short block (a flashcard word, a short line) is played only once
        // the whole audio is in and believable: streaming it meant a repeated
        // word or a neighbouring line was already heard before the refusal
        // could discard it (owner test, 2026-12-16). Longer blocks keep
        // streaming, so the first sound still starts early.
        const buffered = block.length <= 48;
        samples = prefetched
          ? await prefetched
          : await requestSpeech(
              block,
              buffered ? undefined : onChunk,
              cacheMode,
              controller.signal,
              options.voice,
              discardBlock,
              { force: options.force },
            );
      } catch (error) {
        if (requestId !== playRequest) return;
        if (scheduledAny && options.browserFallback === false) {
          // No robotic voice: fail once the queued audio ends, so the caller can retry.
          partialFailure = new SpeechPartialError(
            error instanceof Error ? error.message : "Audio stopped.",
            blocks.slice(index).join(" "),
          );
          break;
        }
        if (scheduledAny) {
          // Some blocks may already be queued when a later stream block fails.
          // Keep the episode complete by speaking the failed block and anything
          // after it with the browser voice once the queued audio has finished.
          fallbackRemainder = blocks.slice(index).join(" ");
          announceVoiceBusy(error);
          break;
        }
        if (controller.signal.aborted) return;
        if (options.browserFallback === false) throw error;
        try {
          options.onFallback?.();
          announceVoiceBusy(error);
          return await speakWithBrowser(value, rate);
        } catch {
          // Neither EVO's voice nor the device's own could play it.
          throw new Error("The audio is unavailable right now. Please try again.");
        }
      }
      if (requestId !== playRequest) return;
      // Prepare the next block while this one is already playing.
      const next = blocks[index + 1];
      prefetched = next
        ? requestSpeech(next, undefined, cacheMode, controller.signal, options.voice, undefined, {
            preparation: true,
          }).catch(() => {
            throw new Error("The rest of the answer could not be played.");
          })
        : null;
      if (!streamedThisBlock) scheduleSamples(samples);
    }

    if (requestId !== playRequest) return;
    if (context.state === "suspended") {
      await Promise.race([
        context.resume().catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, AUDIO_RESUME_WAIT_MS)),
      ]);
    }
    const finalSource: AudioBufferSourceNode | undefined = lastSource;
    if (!finalSource) throw new Error("Audio could not start on this device. Please tap again.");
    const remainingMs = Math.max(0, playhead - context.currentTime) * 1000;
    await waitForPlaybackEnd(
      () =>
        requestId !== playRequest ||
        !activeSources.has(finalSource) ||
        context.currentTime >= playhead + 0.1,
      remainingMs + PLAYBACK_END_GRACE_MS,
      // Checked often, so what waits for the end of the voice (a listen card's
      // rating buttons) opens right after it.
      80,
    );
    if (partialFailure && requestId === playRequest) throw partialFailure;
    if (fallbackRemainder && requestId === playRequest) {
      options.onFallback?.();
      await speakWithBrowser(fallbackRemainder, rate);
    }
  } finally {
    abortControllers.delete(controller);
  }
}
