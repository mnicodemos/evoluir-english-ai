import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: "test" } } }) } },
}));
vi.mock("sonner", () => ({ toast: { info: vi.fn() } }));
vi.mock("@/lib/studentErrorLog", () => ({ reportStudentError: vi.fn() }));
vi.mock("@/lib/speechPlausibility", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/speechPlausibility")>()),
  speechPlausibility: () => "ok",
  shortSpeechPlausible: () => true,
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it("a tap generates EVO audio while a cache-only preparation is still pending and misses", async () => {
  const started = vi.fn();
  const fallback = vi.fn();
  let releaseMiss!: () => void;
  let lookupStarted!: () => void;
  const lookup = new Promise<void>((resolve) => {
    lookupStarted = resolve;
  });
  const miss = new Promise<Response>((resolve) => {
    releaseMiss = () => resolve(new Response(null, { status: 204 }));
  });
  const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body)) as { cacheOnly?: boolean };
    if (body.cacheOnly) {
      lookupStarted();
      return miss;
    }
    releaseMiss();
    return new Response(
      `data: ${JSON.stringify({ type: "speech.audio.delta", audio: btoa("\0".repeat(4800)) })}\n\n`,
      { headers: { "Content-Type": "text/event-stream" } },
    );
  });
  class FakeAudioContext {
    state = "running";
    currentTime = 100;
    destination = {};
    createBuffer(_channels: number, length: number) {
      return { duration: 0, getChannelData: () => new Float32Array(length) };
    }
    createBufferSource() {
      return {
        playbackRate: { value: 1 },
        connect() {},
        start() {
          queueMicrotask(() => this.onended?.());
        },
        stop() {},
        onended: null as (() => void) | null,
      };
    }
    createGain() {
      return { gain: { value: 1 }, connect() {} };
    }
  }
  vi.stubGlobal("window", {
    AudioContext: FakeAudioContext,
    setTimeout,
    atob,
    speechSynthesis: { resume() {}, getVoices: () => [] },
  });
  vi.stubGlobal("fetch", fetchMock);
  const { prepareSpeech, speakEnglish } = await import("@/lib/speech");
  prepareSpeech("resilient", { cache: "persistent", cacheOnly: true });
  await lookup;
  await speakEnglish("resilient", {
    cache: "persistent",
    browserFallback: false,
    onStart: started,
    onFallback: fallback,
  });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(started).toHaveBeenCalledOnce();
  expect(fallback).not.toHaveBeenCalled();
  // Subsequent playback reuses the generated audio, not another paid request.
  await speakEnglish("resilient", { cache: "persistent", browserFallback: false });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
