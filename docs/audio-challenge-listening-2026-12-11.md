# Lesson challenge audio and Listening playback (2026-12-11)

## Cause (measured)
- The voice model sometimes treated a line as a question or instruction to itself instead of a text to read.
  The second half of the C2 challenge line ("…what do they mean? Pause and answer out loud.") returned, in 6 tries
  with the old request: no sound 3 times (8 to 15 s each) and 31.6 s and 71.5 s of an improvised answer twice.
- Each failed try used one of the student's voice requests; the retries then met the "one at a time" / "too quickly"
  guard and Google's per-minute limit (429). The browser treated any 429 as "pause every voice request for a
  minute", so Listening fell back to the device voice, which failed with "Could not play this pronunciation".
- A listener leaving before the stream was read left the usage record open for 30 s, holding a voice slot.
- The retry of a half-played line replayed its first half (the question again).

## Fix
- `ttsPrompt` (src/lib/speechPlausibility.ts): the text is sent as a transcript to read word for word. Same text,
  5 tries: 4 correct readings (5.4 to 7.1 s), 1 refused by the guard below.
- `speechPlausibility`: audio far longer or shorter than a reading of its text is refused on the server (never
  sent, never cached; the shared cache key is unchanged and an implausible cached audio is ignored) and in the
  browser (saved audio is dropped and asked again).
- /api/speech answers a refusal with its `code`; the browser asks again after 2.5 s for `concurrent_limit` and
  `rate_limit` instead of pausing all audio. A dropped request closes its usage record at once.
- `SpeechPartialError.remaining`: a retry speaks only what was not heard yet.
- Lesson audio: "Preparing this line's audio…" while waiting; when a line still fails, its text and translation
  are shown with "Try the audio again" and "Continue without this audio" (Your turn still follows a challenge).
- Listening: the failure stays on screen with "Try the audio again" (same speed) and "Show the sentence".

## Checked
- Browser, C2 test account, lesson "Listening to Dense Debate": question played, Your turn shown with the answer
  hidden, "Hear the model answer" played the answer and the dialogue went on, no error; the answer text shows
  after the try. With the voice service forced down: the line's text with retry and continue.
- Browser, Listening: normal and slower speeds played without error; with the voice service and the device voice
  forced down: message, sentence readable, retry plays.
- 1,173 automated tests pass (6 new in speechPlausibility.test.ts).

## Same rule on the other voice screens (read on 2026-12-11)
Every screen speaks through `speakEnglish`, so the reading request, the guard and the retries apply to all.
- Fixed: lesson flashcards of listening (a failed audio left Again / Hard / Easy locked; the card is now rated from
  its written answer), Daily reading (a failure was silent; it now says so, text on screen), meditations (one more
  try before the session stops).
- Already followed it: placement test (shows the sentence), Vocabulary, offline words, Weather talk, AI Speaking and
  the video call (text on screen, message, tap again), Listening's shadowing (message, tap again).
- Not run in the browser: flashcards, reading and meditation failures (code read; tests and typecheck pass).
