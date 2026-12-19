import { LoadingNotice } from "@/components/LoadingNotice";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  BookmarkCheck,
  GraduationCap,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Send,
  Sparkles,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { EvoAvatar } from "@/components/EvoAvatar";
import { EvoGuide } from "@/components/EvoGuide";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useProfile } from "@/hooks/useProfile";
import { useLogTimeOnExit, useTimeSpent } from "@/hooks/useTimeSpent";
import { loadTeacherSession, teacherTurn } from "@/lib/aiTeacher.functions";
import {
  buildTeacherHistory,
  parseStoredMessages,
  teacherErrorMessage,
  validateTeacherMessage,
  TEACHER_MESSAGE_MAX,
  type TeacherChatMessage,
} from "@/lib/teacherChat";
import { useUiLang } from "@/lib/uiLang";
import { uiPt } from "@/lib/uiDictionary";
import {
  cancelVoiceRecording,
  startVoiceRecording,
  stopVoiceRecording,
} from "@/lib/voice-recorder";
import { transcribeAudio } from "@/lib/transcribe";

/**
 * Display-only formatting for teacher replies: the "Correct form:" line becomes a
 * highlighted quote and "Idea 1/Idea 2" lines become a short list, so the student
 * spots the fix and the task at a glance. The stored message text is unchanged.
 */
function formatTeacherReply(content: string): string {
  return content
    .split("\n")
    .map((line) => {
      const trimmed = line.trim().replace(/^\*\*(.+?)\*\*/, "$1");
      const correct = trimmed.match(/^correct(?:ed)? (?:form|sentence|version):\s*(.+)$/i);
      if (correct) return `> ✅ **Correct form:** ${correct[1]}`;
      const idea = trimmed.match(/^idea (\d+):\s*(.+)$/i);
      if (idea) return `- **Idea ${idea[1]}:** ${idea[2]}`;
      // Session recap and the beginners' Portuguese line stand out too.
      const recap = trimmed.match(/^(today you practised|to review):\s*(.+)$/i);
      if (recap) return `> **${recap[1]}:** ${recap[2]}`;
      const pt = trimmed.match(/^em português:\s*(.+)$/i);
      if (pt) return `> 🇧🇷 _${pt[1]}_`;
      return line;
    })
    .join("\n");
}

const suggestions = [
  "Explain a grammar topic",
  "Practice vocabulary",
  "Correct my English",
  "Let's practice conversation",
];

const quickActions = ["Practise this", "Explain another way"];

const MODE_LABEL: Record<string, string> = {
  EXPLAIN: "Explaining",
  PRACTICE: "Practising",
  CORRECT: "Correcting",
  EXAMPLE: "Examples",
  REVIEW: "Reviewing",
  CONVERSATION: "Conversation",
  COACH: "Coach session",
};

const COACH_START_MESSAGE = "Start a guided study session with me.";

const errorCopy: Record<string, string> = {
  offline: "You seem to be offline. Check your connection and try again.",
  quota: "You have reached your AI usage limit for now. Please try again later.",
  auth: "Your session expired. Please sign in again.",
  network: "The teacher is unavailable right now. Please try again.",
  busy: "The AI service is very busy right now. Please wait a minute and send your message again.",
  pending: "Your previous message is still being answered. Wait a few seconds and send it again.",
  failed: "EVO could not answer this message. Please send it again.",
  unknown: "Something went wrong. Please try again.",
};

export function AiTeacherChat({ lessonId }: { lessonId?: string }) {
  const { lang } = useUiLang();
  const t = (label: string) => (lang === "pt" ? (uiPt[label] ?? label) : label);
  const queryClient = useQueryClient();

  const [messages, setMessages] = useState<TeacherChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState("");
  const [micState, setMicState] = useState<"idle" | "recording" | "transcribing">("idle");
  const micBusy = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [mode, setMode] = useState<string | null>(null);
  const [coachActive, setCoachActive] = useState(false);
  // The last reply's mistake went to "My mistakes" for spaced review.
  const [mistakeSaved, setMistakeSaved] = useState(false);

  useEffect(() => () => cancelVoiceRecording(), []);

  async function toggleTeacherMicrophone() {
    if (micBusy.current) return;
    micBusy.current = true;
    try {
      if (micState === "recording") {
        setMicState("transcribing");
        const audio = await stopVoiceRecording();
        const transcript = await transcribeAudio(audio);
        setInput((current) =>
          [current.trim(), transcript]
            .filter(Boolean)
            .join(current.trim() ? " " : "")
            .slice(0, TEACHER_MESSAGE_MAX),
        );
        setMicState("idle");
        requestAnimationFrame(() => inputRef.current?.focus());
      } else {
        await startVoiceRecording();
        setMicState("recording");
      }
    } catch (cause) {
      cancelVoiceRecording();
      setMicState("idle");
      toast.error(
        cause instanceof Error ? cause.message : t("Microphone unavailable. Please try again."),
      );
    } finally {
      micBusy.current = false;
    }
  }

  // Time with the AI Teacher counts toward today's minutes once the student
  // has written at least one message (saved when leaving the screen).
  const { data: profile } = useProfile();
  const minutesSpent = useTimeSpent();
  useLogTimeOnExit({
    timer: minutesSpent,
    profile: messages.some((message) => message.role === "user") ? profile : null,
    type: "teacher",
    title: "AI Teacher",
  });
  const [coachState, setCoachState] = useState<{
    stage: string;
    turn: number;
    maxTurns: number;
    scenario?: string;
    finished: boolean;
  } | null>(null);

  const inputRef = useRef<HTMLTextAreaElement>(null);

  const session = useQuery({
    queryKey: ["teacher-session", lessonId ?? null],
    queryFn: () => loadTeacherSession({ data: lessonId ? { lessonId } : {} }),
    staleTime: 5 * 60 * 1000,
  });

  // Hydrate the last conversation once, so the student continues where they stopped.
  useEffect(() => {
    if (started || !session.data?.conversation) return;
    const stored = parseStoredMessages(session.data.conversation.messages);
    if (stored.length === 0) return;
    setMessages(stored);
    setConversationId(session.data.conversation.id);
    setStarted(true);
  }, [session.data, started]);

  const turn = useMutation({
    mutationFn: async (vars: {
      message: string;
      coach: boolean;
      history: ReturnType<typeof buildTeacherHistory>;
    }) => {
      const attempt = () =>
        teacherTurn({
          data: {
            message: vars.message,
            ...(conversationId ? { conversationId } : {}),
            ...(lessonId ? { lessonId } : {}),
            history: vars.history,
            ...(vars.coach ? { coach: true } : {}),
          },
        });
      // One automatic retry on a transient failure (owner test, 2026-12-19:
      // the C2 teacher answered a generic error twice). Quota, auth, offline
      // and a still-running previous answer are never retried.
      return attempt().catch((err: unknown) => {
        const kind = teacherErrorMessage(err);
        if (kind !== "busy" && kind !== "network" && kind !== "failed" && kind !== "unknown") {
          throw err;
        }
        return attempt();
      });
    },
    onSuccess: (result) => {
      if (result.conversationId) setConversationId(result.conversationId);
      setMode(result.mode ?? null);
      setCoachState(result.coach ?? null);
      if (result.coach?.finished) setCoachActive(false);
      setMessages((prev) => [...prev, { role: "assistant", content: result.reply }]);
      setMistakeSaved(!!result.mistakeSaved);
      void queryClient.invalidateQueries({ queryKey: ["teacher-session"] });
    },
    onError: (err, vars) => {
      setError(errorCopy[teacherErrorMessage(err)] ?? errorCopy["unknown"]!);
      setMessages((prev) => (prev.at(-1)?.role === "user" ? prev.slice(0, -1) : prev));
      // The typed question is never lost to an error: it goes back to the
      // box so the student can send it again (owner test, 2026-12-19).
      setInput((current) => current || vars.message);
    },
  });

  function send(raw: string, options?: { coach?: boolean; resetHistory?: boolean }) {
    const { ok, value } = validateTeacherMessage(raw);
    if (!ok || turn.isPending) return;
    setError(null);
    setStarted(true);
    setInput("");
    const history = options?.resetHistory ? [] : buildTeacherHistory(messages);
    setMessages((prev) =>
      options?.resetHistory
        ? [{ role: "user", content: value }]
        : [...prev, { role: "user", content: value }],
    );
    turn.mutate({ message: value, coach: options?.coach ?? coachActive, history });
  }

  function startCoachSession() {
    if (turn.isPending) return;
    setConversationId(undefined);
    setCoachActive(true);
    setCoachState(null);
    send(COACH_START_MESSAGE, { coach: true, resetHistory: true });
  }

  function newConversation() {
    setMessages([]);
    setMistakeSaved(false);
    setConversationId(undefined);
    setInput("");
    setError(null);
    setStarted(true);
    setCoachActive(false);
    setCoachState(null);
    inputRef.current?.focus();
  }

  const ctx = session.data?.context;

  return (
    // Phones: the page is exactly one screen tall (main padding and the bottom
    // navigation taken out) and the conversation takes all the free height.
    <div className="flex h-[calc(100dvh-7.5rem-env(safe-area-inset-bottom))] w-full max-w-none flex-col gap-3 sm:h-auto sm:gap-4">
      <div className="flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-3">
        {/* The same page header as the other pages (user request). */}
        <PageHeader
          guide="teacher"
          icon={Sparkles}
          accent="grammar"
          className="min-w-0"
          title={t("AI Teacher")}
          description={t("Practice English with your personal AI teacher")}
          descriptionClassName="mt-0.5 text-xs sm:text-sm"
        />
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <Button
            variant="secondary"
            size="sm"
            onClick={startCoachSession}
            disabled={turn.isPending}
          >
            <GraduationCap className="size-4" aria-hidden="true" />
            {t("Start coach session")}
          </Button>
          <Button variant="outline" size="sm" onClick={newConversation}>
            <Plus className="size-4" aria-hidden="true" />
            {t("New conversation")}
          </Button>
        </div>
      </div>

      {(ctx?.cefrLevel || ctx?.focusSkill || ctx?.lessonTitle || coachState) && (
        <div className="flex flex-wrap items-center gap-2" aria-label={t("Your context")}>
          {ctx?.cefrLevel && (
            <Badge variant="secondary">
              {t("Level")}: {ctx.cefrLevel}
            </Badge>
          )}
          {ctx?.focusSkill && (
            <Badge variant="secondary">
              {t("Focus")}: {t(`focus:${ctx.focusSkill}`)}
            </Badge>
          )}
          {ctx?.lessonTitle && <Badge variant="outline">{ctx.lessonTitle}</Badge>}
          {mode && <Badge variant="outline">{t(MODE_LABEL[mode] ?? mode)}</Badge>}
          {coachState && (
            <Badge variant="outline">
              {coachState.finished
                ? t("Session complete")
                : `${t("Coach step")} ${coachState.turn}/${coachState.maxTurns}`}
            </Badge>
          )}
        </div>
      )}

      {coachState && !coachState.finished && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
          <p className="font-medium text-primary">{t("Training session")}</p>
          {coachState.scenario && (
            <p className="text-muted-foreground">
              {t("Situation")}: {coachState.scenario}
            </p>
          )}
          <p className="text-muted-foreground">
            {t("Answer in English as you would in real life. I will adapt the challenge.")}
          </p>
        </div>
      )}

      {/* Outside the scrolling chat, so the greeting never scrolls out of view. */}
      {/* The saved conversation is still being read: say so instead of showing
          the first-visit greeting, which made the history look gone for a
          moment on every reload (owner report, 2026-12-11). */}
      {messages.length === 0 && session.isPending && (
        <LoadingNotice label={t("Loading your conversation…")} />
      )}
      {messages.length === 0 && !session.isPending && (
        <EvoGuide
          title={t("Hi! I'm EVO. I'm here to help you practise and develop your English.")}
          image="avatar"
        />
      )}

      <div className="card-soft flex min-h-[16rem] flex-1 flex-col overflow-hidden p-0 sm:h-[min(62dvh,42rem)] sm:min-h-[22.5rem] sm:flex-none">
        <Conversation className="flex-1">
          <ConversationContent className="gap-6 p-4">
            {messages.length === 0 && !session.isPending && (
              <div className="flex flex-col gap-4">
                <div className="grid gap-2 sm:grid-cols-2">
                  {suggestions.map((suggestion) => (
                    <Button
                      key={suggestion}
                      variant="outline"
                      onClick={() => send(suggestion)}
                      disabled={turn.isPending}
                      className="h-auto min-h-11 justify-start whitespace-normal py-2.5 text-left"
                    >
                      {t(suggestion)}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message, index) => (
              <Message key={`${message.role}-${index}`} from={message.role}>
                {message.role === "user" ? (
                  <span className="ml-auto text-xs font-medium text-muted-foreground">
                    {t("You")}
                  </span>
                ) : (
                  <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <EvoAvatar decorative className="size-7 sm:size-8" />
                    {t("AI Teacher")}
                  </span>
                )}
                <MessageContent
                  className={message.role === "assistant" ? "max-w-prose" : undefined}
                >
                  <MessageResponse>
                    {message.role === "assistant"
                      ? formatTeacherReply(message.content)
                      : message.content}
                  </MessageResponse>
                </MessageContent>
              </Message>
            ))}

            {messages.at(-1)?.role === "assistant" && !turn.isPending && mistakeSaved && (
              <Link
                to="/mistakes"
                className="inline-flex w-fit items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/20"
              >
                <BookmarkCheck className="size-3.5" aria-hidden="true" />
                {t("Saved to My mistakes for review")}
              </Link>
            )}

            {messages.at(-1)?.role === "assistant" && !turn.isPending && (
              <div className="flex flex-wrap gap-2">
                {quickActions.map((action) => (
                  <Button key={action} variant="outline" size="sm" onClick={() => send(action)}>
                    {t(action)}
                  </Button>
                ))}
              </div>
            )}

            {turn.isPending && (
              <div aria-live="polite" className="flex items-center gap-2 text-sm">
                <EvoAvatar decorative className="size-7 sm:size-8" />
                <Shimmer>{t("Teacher is thinking...")}</Shimmer>
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {t(error)}
              </p>
            )}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>

        <form
          className="flex items-end gap-2 border-t border-border bg-card p-3"
          onSubmit={(event) => {
            event.preventDefault();
            send(input);
          }}
        >
          <label className="sr-only" htmlFor="teacher-message">
            {t("Type your message")}
          </label>
          <Textarea
            id="teacher-message"
            ref={inputRef}
            value={input}
            maxLength={TEACHER_MESSAGE_MAX}
            rows={2}
            placeholder={t("Type your message...")}
            disabled={turn.isPending || micState === "transcribing"}
            onChange={(event) => setInput(event.target.value)}
            onFocus={(event) => {
              const target = event.currentTarget;
              window.setTimeout(() => target.scrollIntoView({ block: "center" }), 150);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                send(input);
              }
            }}
            className="min-h-[52px] scroll-mb-32 resize-none"
          />
          <div className="flex shrink-0 flex-col gap-2">
            <Button
              type="button"
              size="icon"
              variant={micState === "recording" ? "destructive" : "outline"}
              aria-label={t(
                micState === "recording"
                  ? "Stop recording"
                  : micState === "transcribing"
                    ? "Transcribing speech"
                    : "Record a message",
              )}
              title={t(
                micState === "recording"
                  ? "Stop recording"
                  : micState === "transcribing"
                    ? "Transcribing speech"
                    : "Record a message",
              )}
              disabled={turn.isPending || micState === "transcribing"}
              onClick={() => void toggleTeacherMicrophone()}
            >
              {micState === "transcribing" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : micState === "recording" ? (
                <MicOff className="size-4" aria-hidden="true" />
              ) : (
                <Mic className="size-4" aria-hidden="true" />
              )}
            </Button>
            <Button
              type="submit"
              size="icon"
              className="shrink-0"
              aria-label={t("Send message")}
              disabled={turn.isPending || !validateTeacherMessage(input).ok || micState !== "idle"}
            >
              <Send className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
