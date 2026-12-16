import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Headphones,
  Circle,
  Layers,
  ListChecks,
  MessageSquareText,
  Video,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { showAppNotification } from "@/components/ui/AppNotificationToast";
import { EvoGuide } from "@/components/EvoGuide";
import { FlashcardDeck } from "@/components/FlashcardDeck";
import { LessonQuiz } from "@/components/LessonQuiz";
import { VimeoCaptionPlayer } from "@/components/VimeoCaptionPlayer";
import { LessonPodcast } from "@/components/ReviewPodcast";
import { RealLifeChallengeCard } from "@/components/RealLifeChallengeCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  completeLesson,
  saveVideoProgress,
  useLesson,
  useUserFlashcards,
} from "@/hooks/useLearning";
import { useOpenPathLesson } from "@/hooks/useCurriculum";
import { useLessonRound } from "@/hooks/useLessonRound";
import { useProfile } from "@/hooks/useProfile";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useLogTimeOnExit, useTimeSpent } from "@/hooks/useTimeSpent";
import { vocabularyGenerationFailureKey } from "@/lib/activityIndicators";
import { persistQuizLegacy } from "@/lib/legacyActivity.functions";
import { findBusinessLesson, isBusinessKey } from "@/lib/businessCourse";
import { findCurriculumLesson } from "@/lib/curriculum";
import { getSummaryVideoForLesson } from "@/lib/curriculum.functions";
import { REVIEW_TEST_QUESTIONS } from "@/lib/lessonPlanSizing";
import { useLessonAudioImage } from "@/hooks/useHomeImages";
import { hasLessonPodcast } from "@/lib/reviewPodcast";
import { lessonChecklist } from "@/lib/lessonChecklist";
import { buildLessonGuide } from "@/lib/lessonGuide";
import { lessonVideoEmbedUrl, vimeoVideoId } from "@/lib/lessonVideoDisplay";
import {
  finalizeLessonQuiz,
  LESSON_QUIZ_PASS_SCORE,
  lessonCompletionUnlocksVocabulary,
} from "@/lib/quizCompletion";
import { uiPt } from "@/lib/uiDictionary";
import { useUiLang } from "@/lib/uiLang";
import { dailyWords } from "@/lib/vocabularyPlan.functions";
import { vocabularySingleFlight } from "@/lib/vocabularySingleFlight";
import { removeStorage, writeStorage } from "@/lib/safeStorage";
import { announceStudyInteraction } from "@/lib/focusStudyOffer";
import { lessonSkillLabel } from "@/lib/lessonPresentation";
import { LoadingNotice } from "@/components/LoadingNotice";
import { refreshLearningCompletion } from "@/lib/learningCompletionCache";

const LESSON_TABS = new Set(["summary", "audio", "flashcards", "quiz"]);

export const Route = createFileRoute("/_authenticated/learning/$lessonId")({
  head: () => ({
    meta: [
      { title: "Lesson - Evoluir+ English AI" },
      {
        name: "description",
        content:
          "Listen to the lesson dialogue, review the flashcards and take the quiz of this lesson.",
      },
      { property: "og:title", content: "Lesson - Evoluir+ English AI" },
      {
        property: "og:description",
        content: "Lesson audio, summary, flashcards and quiz in one English lesson.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LessonPage,
});

function LessonPage() {
  const { lessonId } = Route.useParams();
  const { lang } = useUiLang();
  const t = (text: string) => (lang === "pt" ? (uiPt[text] ?? text) : text);
  const { data, isLoading, error: lessonError, refetch: refetchLesson } = useLesson(lessonId);
  const { data: profile } = useProfile();
  const { data: lessonRound } = useLessonRound();
  const { data: cardStates } = useUserFlashcards();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const minutesSpent = useTimeSpent();
  const saveQuizLegacy = useServerFn(persistQuizLegacy);
  const generateVocabulary = useServerFn(dailyWords);
  useLogTimeOnExit({
    timer: minutesSpent,
    profile,
    type: "lesson_practice",
    title: "Lesson practice",
  });

  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  // The quiz was just passed in this visit: the checklist turns at once,
  // before the saved completion is read back (owner report, 2026-12-11: "Pass
  // the quiz" stayed "still to do" until a reload).
  const [passedNow, setPassedNow] = useState(false);
  useEffect(() => setPassedNow(false), [lessonId]);
  const [lessonAudioImageFailed, setLessonAudioImageFailed] = useState(false);
  // Remember which tab the user was on so leaving mid-lesson brings them back.
  const [activeTab, setActiveTab] = usePersistentState<string>(`lesson-tab:${lessonId}`, "summary");

  const lesson = data?.lesson;

  // A path lesson saved without its quiz (interrupted generation) is repaired on
  // open, whatever link brought the student here. The server only writes the
  // missing quiz/cards into the same lesson, never a second lesson.
  const repairLesson = useOpenPathLesson();
  const repairTried = useRef<string | null>(null);
  const business = isBusinessKey(lesson?.curriculum_key);
  const repairPlan = lesson?.curriculum_key
    ? business
      ? findBusinessLesson(lesson.curriculum_key, lesson.level)
      : findCurriculumLesson(lesson.curriculum_key)
    : null;
  // Review I and II use only Summary (video + guide) and Quiz. The Review Test
  // remains Quiz-only; regular lessons keep all four learning tabs.
  const isReviewUnit = !!repairPlan?.reviewUnits.length && !repairPlan.isReviewTest;
  // A level's final test is only taken on its own page, where passing promotes
  // the student; opening it as an ordinary lesson would skip the promotion.
  const isFinalTest = !!lesson?.curriculum_key?.endsWith("-final");
  // Curriculum and Business lessons use the EVO + Leo dialogue instead of a video (owner
  // decision, 2026-10-30: no videos in Business English); the review Test has neither.
  const podcast = hasLessonPodcast(repairPlan);
  useEffect(() => {
    if (isFinalTest) navigate({ to: "/learning/final-test", replace: true });
  }, [isFinalTest, navigate]);
  useEffect(() => {
    if (repairPlan?.isReviewTest) {
      setActiveTab("quiz");
    } else if (!LESSON_TABS.has(activeTab)) {
      // A tab remembered from an older version (the old "video" tab) no longer
      // exists; without this the lesson opened with nothing selected.
      setActiveTab("summary");
    } else if (isReviewUnit && (activeTab === "audio" || activeTab === "flashcards")) {
      setActiveTab("summary");
    }
  }, [repairPlan?.isReviewTest, isReviewUnit, activeTab, setActiveTab]);
  const needsQuizRepair =
    !!data &&
    !!repairPlan &&
    (repairPlan.isReviewTest ? data.quiz.length < REVIEW_TEST_QUESTIONS : data.quiz.length === 0);
  useEffect(() => {
    if (!needsQuizRepair || !repairPlan || repairTried.current === lessonId) return;
    repairTried.current = lessonId;
    repairLesson
      .mutateAsync(repairPlan.key)
      .then(() => queryClient.invalidateQueries({ queryKey: ["lesson", lessonId] }))
      .catch(() => {
        toast.error("We could not prepare this quiz. Please try again.");
      });
  }, [needsQuizRepair, repairPlan, lessonId, repairLesson, queryClient]);
  // Summary videos are shared by curriculum key, so they remain available
  // even when this student has no lesson row yet.
  const fetchSummaryVideo = useServerFn(getSummaryVideoForLesson);
  const lessonAudioImageQuery = useLessonAudioImage();
  const summaryVideoQuery = useQuery({
    queryKey: ["summary-video", lesson?.curriculum_key],
    queryFn: () => fetchSummaryVideo({ data: { key: lesson!.curriculum_key! } }),
    enabled: !!lesson?.curriculum_key,
    retry: false,
  });
  const summaryVideoEmbedUrl = lessonVideoEmbedUrl(
    summaryVideoQuery.data?.url ?? lesson?.video_url,
  );
  const progress = videoProgress ?? data?.userLesson?.video_progress ?? 0;
  const lessonSkill = lesson?.skill
    ? t(lesson.skill.charAt(0).toUpperCase() + lesson.skill.slice(1))
    : null;

  // The Learning Guide is built from lesson content already stored — no AI call.
  const guide = buildLessonGuide(
    {
      title: lesson?.title ?? "",
      objective: lesson?.objective ?? "",
      summary: lesson?.summary ?? "",
      skill: lesson?.skill,
      level: lesson?.level,
    },
    data?.flashcards ?? [],
  );

  const cardIds = new Set((data?.flashcards ?? []).map((card) => card.id));
  const reviewedCards = (cardStates ?? []).filter(
    (state) => cardIds.has(state.flashcard_id) && state.times_reviewed > 0,
  ).length;
  const checklist = lessonChecklist({
    hasVideo: !!(lesson?.video_url || summaryVideoQuery.data?.url),
    podcast,
    videoWatched: progress >= 100,
    cardsTotal: data?.flashcards.length ?? 0,
    cardsReviewed: reviewedCards,
    quizPassed: passedNow || !!data?.userLesson?.completed_at,
    quizOnly: isReviewUnit || !!repairPlan?.isReviewTest,
  });

  async function handleProgress(percent: number) {
    setVideoProgress(percent);
    if (!profile) return;
    await saveVideoProgress(profile.id, lessonId, percent);
    queryClient.invalidateQueries({ queryKey: ["user-lessons"] });
    queryClient.invalidateQueries({ queryKey: ["study-snapshot"] });
  }

  async function finishLesson(score: number, attemptKey: string) {
    if (!profile) return;
    const wasAlreadyCompleted = !!data?.userLesson?.completed_at;
    // The server already graded this attempt; show the pass while it is saved.
    if (score >= LESSON_QUIZ_PASS_SCORE) setPassedNow(true);
    const result = await finalizeLessonQuiz(score, {
      persistLegacy: async () => {
        // Lessons do not feed the Your progress bars: each bar comes from its own
        // module (Listening Lab, Vocabulary, AI Speaking, Writing AI Corrector).
        await saveQuizLegacy({
          data: { attemptKey, activityType: "lesson", minutes: minutesSpent(1) },
        });
      },
      completeLesson: async () => {
        await completeLesson(attemptKey);
      },
    }).catch(() => null);
    if (!result) {
      setPassedNow(false);
      toast.error("The lesson could not be saved as completed. Open it again or redo the quiz.");
      return;
    }
    // A lesson only counts as completed with a quiz score of 70% or more.
    if (!result.passed) {
      queryClient.invalidateQueries({ queryKey: ["quiz-results"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["study-snapshot"] });
      queryClient.invalidateQueries({ queryKey: ["minutes-today"] });
      toast.info("Score below 70%. Review the lesson and retake the quiz to complete it.");
      return;
    }
    // The saved completion, written into this lesson's own read at once, then
    // every other reader is refreshed from the database.
    queryClient.setQueryData<typeof data>(["lesson", lessonId], (current) =>
      current
        ? {
            ...current,
            userLesson: {
              lesson_id: lessonId,
              video_progress: current.userLesson?.video_progress ?? 0,
              progress: current.userLesson?.progress ?? 100,
              ...current.userLesson,
              completed_at: current.userLesson?.completed_at ?? new Date().toISOString(),
            },
          }
        : current,
    );
    queryClient.invalidateQueries({ queryKey: ["user-lessons"] });
    queryClient.invalidateQueries({ queryKey: ["quiz-results"] });
    queryClient.invalidateQueries({ queryKey: ["profile"] });
    queryClient.invalidateQueries({ queryKey: ["study-snapshot"] });
    queryClient.invalidateQueries({ queryKey: ["minutes-today"] });
    // A completed lesson unlocks a new vocabulary batch: refresh it right away.
    queryClient.invalidateQueries({ queryKey: ["lesson-round"] });
    queryClient.invalidateQueries({ queryKey: ["daily-words"] });
    queryClient.invalidateQueries({ queryKey: ["vocabulary"] });
    queryClient.invalidateQueries({ queryKey: ["lesson", lessonId] });

    // Daily indicators and pedagogical cards use their own caches, not study-snapshot.
    await refreshLearningCompletion(queryClient);

    showAppNotification({
      id: "learning-lesson-completed",
      title: t("Lesson completed"),
      description: t("Your score: {score}%").replace("{score}", String(score)),
      variant: "success",
      duration: 6000,
    });

    // Only a newly completed lesson unlocks a batch. Generate it now so the
    // Dashboard can advertise saved words before Vocabulary is ever opened.
    if (lessonCompletionUnlocksVocabulary({ passed: result.passed, wasAlreadyCompleted })) {
      const unlockedRound = lessonRound === undefined ? null : lessonRound + 1;
      const failureKey =
        unlockedRound === null ? null : vocabularyGenerationFailureKey(profile.id, unlockedRound);
      try {
        const words = await vocabularySingleFlight(profile.id, () =>
          generateVocabulary({ data: { level: profile.level } }),
        );
        if (failureKey) removeStorage(failureKey);
        if (words.length > 0) {
          await queryClient.invalidateQueries({ queryKey: ["vocabulary-batch-progress"] });
        }
      } catch (error) {
        // A dropped connection or a slot still busy is not a failed batch: the
        // Dashboard and Vocabulary pick it up again right away.
        const transient =
          error instanceof Error &&
          /already running|busy|wait|fetch|network|abort|load failed/i.test(error.message);
        if (failureKey && !transient) writeStorage(failureKey, String(Date.now()));
        // Lesson completion remains authoritative. Vocabulary keeps its existing
        // manual retry path when generation is temporarily unavailable.
      }
    }
  }

  if (isLoading || !lesson) {
    return (
      <AppShell>
        {isLoading ? (
          <div className="space-y-4">
            <LoadingNotice label="Opening your lesson…" />
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : lessonError ? (
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span>
              We couldn't open this lesson right now. Check your connection and try again.
            </span>
            <Button variant="outline" size="sm" onClick={() => void refetchLesson()}>
              Try again
            </Button>
            <Link to="/learning" className="underline">
              Learning Center
            </Link>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">This lesson was not found.</p>
        )}
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          to={business ? "/business" : "/learning"}
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {business ? "Business English" : "Learning Center"}
        </Link>

        <header className="animate-rise">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-secondary px-2.5 py-1 capitalize text-foreground/70">
              {t(lessonSkillLabel(lesson.skill, lesson.category))}
            </span>
            <span className="rounded-full bg-secondary px-2.5 py-1 capitalize text-foreground/70">
              {lesson.level}
            </span>
          </div>
          <h1 className="mt-3 break-words text-3xl font-bold">{lesson.title}</h1>
          <p className="mt-2 max-w-2xl break-words text-sm text-muted-foreground">
            {lesson.objective}
          </p>
        </header>

        <EvoGuide
          title={
            lessonSkill
              ? t("Let's practise {skill} in a new context.").replace("{skill}", lessonSkill)
              : t("Let's practise this skill in a new context.")
          }
          image="avatar"
          className="card-soft p-4 sm:p-5"
        />

        {data.userLesson?.completed_at && (
          <section className="card-soft flex flex-wrap items-center justify-between gap-3 border-success/40 bg-success/10 p-5">
            <div>
              <p className="text-sm font-semibold">Lesson completed</p>
              <p className="text-xs text-muted-foreground">
                {isReviewUnit || repairPlan?.isReviewTest
                  ? "Everything you did is saved. You can review the summary and retake the quiz."
                  : "Everything you did is saved. Want to practise again? Redo the flashcards or the quiz."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!isReviewUnit && !repairPlan?.isReviewTest && (
                <Button variant="outline" size="sm" onClick={() => setActiveTab("flashcards")}>
                  <Layers className="size-4" /> Flashcards
                </Button>
              )}
              {isReviewUnit && (
                <Button variant="outline" size="sm" onClick={() => setActiveTab("summary")}>
                  <BookOpen className="size-4" /> Summary
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setActiveTab("quiz")}>
                <ListChecks className="size-4" /> Quiz
              </Button>
            </div>
          </section>
        )}

        {!data.userLesson?.completed_at && (
          <section className="card-soft space-y-3 p-5" aria-label={t("Lesson checklist")}>
            <p className="text-sm font-semibold">
              {lang === "pt" ? "O que falta nesta lição" : "What is left in this lesson"}
            </p>
            <ul className="space-y-2">
              {checklist.items
                .filter((item) => !repairPlan?.reviewUnits.length || item.id === "quiz")
                .map((item) => (
                  <li key={item.id} className="flex items-center gap-2 text-sm">
                    {item.done ? (
                      <CheckCircle2
                        className="size-4 shrink-0 text-[oklch(0.55_0.15_150)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    )}
                    <span className={item.done ? "text-muted-foreground line-through" : ""}>
                      {t(item.label)}
                    </span>
                    <span className="sr-only">{item.done ? t("done") : t("still to do")}</span>
                  </li>
                ))}
            </ul>
            {checklist.onlyVideoPending && (
              <p className="text-xs text-muted-foreground">
                {lang === "pt"
                  ? podcast
                    ? "Você já fez o resto — só falta ouvir o áudio."
                    : 'Você já fez o resto — só falta tocar em "Eu assisti" no vídeo.'
                  : podcast
                    ? "You did everything else — only the audio is left."
                    : 'You did everything else — only the "I watched it" button on the video is left.'}
              </p>
            )}
          </section>
        )}

        <Tabs
          value={activeTab}
          onValueChange={(value) => {
            if (value === "audio" || value === "flashcards" || value === "quiz") {
              announceStudyInteraction(document.querySelector("main"), "learning");
            }
            setActiveTab(value);
          }}
        >
          <TabsList
            className={`relative z-10 grid h-auto min-h-12 w-full ${repairPlan?.isReviewTest ? "grid-cols-1" : isReviewUnit ? "grid-cols-2" : "grid-cols-4"} gap-1 p-1 sm:gap-2`}
          >
            {!repairPlan?.isReviewTest && !isReviewUnit && (
              <>
                <TabsTrigger
                  value="summary"
                  aria-label="Summary"
                  className="min-w-0 gap-1 px-1.5 text-xs sm:gap-1.5 sm:px-3 sm:text-sm"
                >
                  <BookOpen className="size-4" /> <span className="hidden sm:inline">Summary</span>
                </TabsTrigger>
                <TabsTrigger
                  value="audio"
                  aria-label={t("Lesson audio")}
                  className="min-w-0 gap-1 px-1.5 text-xs sm:gap-1.5 sm:px-3 sm:text-sm"
                >
                  <Headphones className="size-4" />{" "}
                  <span className="hidden sm:inline">{t("Lesson audio")}</span>
                </TabsTrigger>
                <TabsTrigger
                  value="flashcards"
                  aria-label="Flashcards"
                  className="min-w-0 gap-1 px-1.5 text-xs sm:gap-1.5 sm:px-3 sm:text-sm"
                >
                  <Layers className="size-4" /> <span className="hidden sm:inline">Flashcards</span>
                </TabsTrigger>
                <TabsTrigger
                  value="quiz"
                  aria-label="Quiz"
                  className="min-w-0 gap-1 px-1.5 text-xs sm:gap-1.5 sm:px-3 sm:text-sm"
                >
                  <ListChecks className="size-4" /> <span className="hidden sm:inline">Quiz</span>
                </TabsTrigger>
              </>
            )}
            {isReviewUnit && (
              <>
                <TabsTrigger
                  value="summary"
                  aria-label="Summary"
                  className="min-w-0 gap-1 px-1.5 text-xs sm:gap-1.5 sm:px-3 sm:text-sm"
                >
                  <BookOpen className="size-4" /> <span>Summary</span>
                </TabsTrigger>
                <TabsTrigger
                  value="quiz"
                  aria-label="Quiz"
                  className="min-w-0 gap-1 px-1.5 text-xs sm:gap-1.5 sm:px-3 sm:text-sm"
                >
                  <ListChecks className="size-4" /> <span>Quiz</span>
                </TabsTrigger>
              </>
            )}
            {repairPlan?.isReviewTest && (
              <TabsTrigger
                value="quiz"
                aria-label="Quiz"
                className="min-w-0 gap-1 px-1.5 text-xs sm:gap-1.5 sm:px-3 sm:text-sm"
              >
                <ListChecks className="size-4" /> <span>Quiz</span>
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent
            value="audio"
            hidden={isReviewUnit || !!repairPlan?.isReviewTest}
            className="relative z-0 mt-5 space-y-4"
          >
            {podcast ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-semibold">{t("Lesson audio")}</h2>
                  <p className="text-sm text-muted-foreground">
                    {t("Listen to EVO and LEO explore this lesson before you practise.")}
                  </p>
                </div>
                <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-6">
                  {lessonAudioImageQuery.data?.imageUrl && !lessonAudioImageFailed ? (
                    <img
                      src={lessonAudioImageQuery.data.imageUrl}
                      alt="EVO and Leo"
                      className="mx-auto h-auto w-full rounded-xl object-contain"
                      loading="lazy"
                      onError={() => setLessonAudioImageFailed(true)}
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="min-h-48 w-full rounded-xl bg-muted animate-pulse"
                    />
                  )}
                  <div className="min-w-0 space-y-3">
                    <LessonPodcast
                      compact
                      lessonId={lessonId}
                      level={lesson.level}
                      progress={progress}
                      onProgress={handleProgress}
                      t={t}
                      lang={lang}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t("Tap a line to hear it again from there.")}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <section className="card-soft space-y-2 p-5">
                <h2 className="font-display text-lg font-semibold">{t("Lesson audio")}</h2>
                <p className="text-sm text-muted-foreground">
                  {t(
                    "Audio is not available for this lesson yet. You can watch the video in Summary.",
                  )}
                </p>
                <Button size="sm" onClick={() => setActiveTab("summary")}>
                  <BookOpen className="size-4" /> Summary
                </Button>
              </section>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => setActiveTab("quiz")}>
                <ListChecks className="size-4" /> Now practise
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActiveTab("flashcards")}>
                <Layers className="size-4" /> Review the flashcards
              </Button>
            </div>
          </TabsContent>

          <TabsContent
            value="summary"
            hidden={!!repairPlan?.isReviewTest}
            className="relative z-0 mt-5"
          >
            <div className="card-soft space-y-5 p-6">
              {summaryVideoEmbedUrl ? (
                // One video size across the app (owner request, 2026-10-31): half the
                // card on desktop with a panel beside it, like the level
                // presentation and the extra videos; full width on phones.
                <section
                  className="grid gap-4 lg:grid-cols-2 lg:items-center lg:gap-6"
                  aria-labelledby="summary-video-title"
                >
                  <div className="aspect-video w-full overflow-hidden rounded-xl bg-black shadow-[0_18px_40px_-20px_rgba(0,0,0,0.8)] ring-1 ring-white/10">
                    {["a1", "a2", "b1"].includes(lesson.level.toLowerCase()) &&
                    vimeoVideoId(summaryVideoEmbedUrl) ? (
                      <VimeoCaptionPlayer
                        url={summaryVideoEmbedUrl}
                        title={lesson?.title ?? "Lesson video reinforcement"}
                        captions={summaryVideoQuery.data?.captions ?? []}
                      />
                    ) : (
                      <iframe
                        className="h-full w-full"
                        src={summaryVideoEmbedUrl}
                        title={lesson?.title ?? "Lesson video reinforcement"}
                        loading="lazy"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                      />
                    )}
                  </div>
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-brand-green">
                      Video reinforcement
                    </p>
                    <h3 id="summary-video-title" className="font-display text-xl font-semibold">
                      <span translate="no">{lesson?.title}</span>
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Watch the video, then read the guide below and take the quiz.
                    </p>
                    {lesson.level.toLowerCase() === "b1" ? (
                      <p className="text-xs text-muted-foreground">
                        {lang === "pt"
                          ? "A tradução em português está disponível nas legendas (CC)."
                          : "Portuguese translation is available in captions (CC)."}
                      </p>
                    ) : null}
                  </div>
                </section>
              ) : null}
              <div>
                <h2 className="font-display text-lg font-semibold">
                  {lang === "pt" ? "Guia de Aprendizagem" : "Learning Guide"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {lang === "pt"
                    ? "Tudo o que você precisa desta lição, direto ao ponto."
                    : "Everything you need from this lesson, straight to the point."}
                </p>
              </div>
              {guide.map((section, sectionIndex) => (
                <section
                  key={section.id}
                  className={
                    sectionIndex === 0 ? "space-y-3" : "space-y-3 border-t border-border/60 pt-5"
                  }
                >
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <span aria-hidden="true" className="text-base">
                      {section.emoji}
                    </span>
                    <span>{t(section.title)}</span>
                  </h3>
                  <ul
                    className={
                      section.id === "quick"
                        ? "grid gap-2 sm:grid-cols-2"
                        : section.id === "usage"
                          ? "grid gap-2"
                          : "grid gap-2"
                    }
                  >
                    {section.items.map((item, itemIndex) => (
                      <li
                        key={item}
                        className={
                          section.id === "quick"
                            ? "min-w-0 break-words rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-sm leading-relaxed"
                            : section.id === "attention"
                              ? "min-w-0 break-words rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2.5 text-sm leading-relaxed"
                              : section.id === "before-quiz"
                                ? "flex min-w-0 gap-3 break-words rounded-lg bg-primary/5 px-3 py-2.5 text-sm leading-relaxed"
                                : "min-w-0 break-words rounded-lg bg-secondary/40 px-3 py-2.5 text-sm leading-relaxed"
                        }
                      >
                        {section.id === "before-quiz" && (
                          <span className="shrink-0 font-semibold text-primary">
                            {itemIndex + 1}.
                          </span>
                        )}
                        <span className="min-w-0 break-words">{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              <RealLifeChallengeCard
                lessonKey={lesson?.curriculum_key}
                userId={profile?.id}
                t={t}
              />
            </div>
          </TabsContent>

          <TabsContent
            value="flashcards"
            hidden={isReviewUnit || !!repairPlan?.isReviewTest}
            className="relative z-0 mt-5"
          >
            <FlashcardDeck
              cards={data.flashcards}
              level={profile?.level}
              userId={profile?.id}
              storageKey={profile?.id ? `lesson-cards:${profile.id}:${lessonId}` : null}
              states={cardStates ?? []}
              onRated={() => {
                queryClient.invalidateQueries({ queryKey: ["user-flashcards"] });
                queryClient.invalidateQueries({ queryKey: ["study-snapshot"] });
              }}
              onFinished={() => {
                queryClient.invalidateQueries({ queryKey: ["user-flashcards"] });
                queryClient.invalidateQueries({ queryKey: ["study-snapshot"] });
              }}
            />
          </TabsContent>

          <TabsContent value="quiz" className="relative z-0 mt-5">
            {!data.userLesson?.completed_at &&
            !isReviewUnit &&
            !repairPlan?.isReviewTest &&
            checklist.pending.some((id) => id !== "quiz") ? (
              // The quiz is the last step (test report, 2026-12-14: lessons
              // completed with "Listen to the lesson audio" still unticked).
              // It opens only once the audio and the flashcards are done, so
              // a completed lesson always means the whole checklist.
              <div className="card-soft space-y-3 p-6">
                <p className="text-sm font-semibold">
                  {lang === "pt"
                    ? "Quase lá — o quiz é o último passo"
                    : "Almost there — the quiz is the last step"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {lang === "pt"
                    ? "Ouça o áudio da lição e revise os flashcards antes do quiz. Assim, a lição só conclui com tudo feito."
                    : "Listen to the lesson audio and review the flashcards before the quiz, so the lesson only completes with everything done."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {checklist.pending.includes("video") && (
                    <Button variant="secondary" size="sm" onClick={() => setActiveTab("audio")}>
                      {lang === "pt" ? "Ouvir o áudio" : "Listen to the audio"}
                    </Button>
                  )}
                  {checklist.pending.includes("flashcards") && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setActiveTab("flashcards")}
                    >
                      Flashcards
                    </Button>
                  )}
                </div>
              </div>
            ) : needsQuizRepair ? (
              <div className="card-soft space-y-3 p-6 text-sm text-muted-foreground">
                <p>
                  {repairLesson.isError
                    ? t("We could not prepare this quiz. Please try again.")
                    : t("Preparing this lesson's quiz… this can take about a minute.")}
                </p>
                {repairLesson.isError ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      repairTried.current = null;
                      repairLesson.reset();
                    }}
                  >
                    {t("Try again")}
                  </Button>
                ) : (
                  <Skeleton className="h-24 w-full" />
                )}
              </div>
            ) : (
              <LessonQuiz
                questions={data.quiz}
                level={profile?.level}
                userId={profile?.id}
                lessonId={lessonId}
                onFinished={finishLesson}
                lessonCompleted={!!data.userLesson?.completed_at}
                continueTo={{ to: "/learning", label: "Continue to the next lesson" }}
              />
            )}
          </TabsContent>
        </Tabs>

        <section className="card-soft bg-primary p-6 text-foreground">
          <p className="text-sm text-foreground/75">Practice with AI Speaking</p>
          <h2 className="font-display mt-1 text-xl font-semibold">
            Use what you just learned in a real conversation
          </h2>
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => navigate({ to: "/coach", search: { lesson: lesson.title } })}
          >
            <MessageSquareText className="size-4" /> Start guided practice
          </Button>
        </section>
      </div>
    </AppShell>
  );
}
