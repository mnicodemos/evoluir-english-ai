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
