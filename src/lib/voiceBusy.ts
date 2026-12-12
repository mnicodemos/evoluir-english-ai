// What the student reads while the voice's per-minute limit is reached
// (reliability request, 2026-12-11): a clear message, about how long to wait
// and the alternative in text. Written in the language on screen, since it
// carries a number and the screen translator only matches fixed sentences.

/** Seconds left, rounded up to 5 so the number does not flicker. */
export function voiceBusyWaitSeconds(untilMs: number, nowMs: number): number {
  const seconds = Math.max(0, (untilMs - nowMs) / 1000);
  return Math.min(60, Math.max(5, Math.ceil(seconds / 5) * 5));
}

export function voiceBusyMessage(seconds: number, lang: "pt" | "en"): string {
  return lang === "en"
    ? `EVO's voice is busy right now. Try again in about ${seconds} seconds. Meanwhile, read the text on screen and go on.`
    : `A voz da EVO está ocupada agora. Tente de novo em cerca de ${seconds} segundos. Enquanto isso, leia o texto na tela e siga em frente.`;
}

/**
 * How long to wait before asking once more after the limit answered (owner
 * request, 2026-12-11: retry by itself before any notice). Short, so the
 * student barely notices: the service's own hint when it is brief, else 4 s.
 */
export function voiceLimitRetryWaitMs(retryAfterSeconds: number): number {
  if (!Number.isFinite(retryAfterSeconds) || retryAfterSeconds <= 0) return 4_000;
  return Math.min(5_000, Math.max(2_000, retryAfterSeconds * 1000));
}

/** How long new audio pauses once the retry was refused too: at most a minute. */
export function voiceLimitPauseMs(retryAfterSeconds: number): number {
  if (!Number.isFinite(retryAfterSeconds) || retryAfterSeconds <= 0) return 60_000;
  return Math.min(60_000, retryAfterSeconds * 1000);
}

/** The voice's per-minute limit: only new audio waits; saved audio still plays. */
export class SpeechBusyError extends Error {
  constructor(
    message: string,
    readonly waitSeconds: number,
  ) {
    super(message);
    this.name = "SpeechBusyError";
  }
}
