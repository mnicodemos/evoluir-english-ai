import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  BookOpenText,
  BarChart3,
  ChevronRight,
  Download,
  GraduationCap,
  Headphones,
  Infinity as InfinityIcon,
  Loader2,
  Mic,
  PenLine,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useLearningPath } from "@/hooks/useCurriculum";
import { useUserLessons } from "@/hooks/useLearning";
import { useProfile } from "@/hooks/useProfile";
import { supabase } from "@/integrations/supabase/client";
import { useNextStep } from "@/hooks/useNextStep";
import { skillMeterRows, type SkillMeterStatus } from "@/lib/pedagogy/skillMeter";
import { findLevel } from "@/lib/level";
import { useUiLang } from "@/lib/uiLang";
import { uiPt } from "@/lib/uiDictionary";

/** Dashboard card: course progress + skill scores. */
export function PathProgressCard({
  embedded = false,
  compact = false,
}: {
  embedded?: boolean;
  compact?: boolean;
}) {
  const { lang } = useUiLang();
  const t = (text: string) => (lang === "pt" ? (uiPt[text] ?? text) : text);
  const path = useLearningPath();
  const { data: profile } = useProfile();
  const { data: mine } = useUserLessons();
  const [downloading, setDownloading] = useState(false);

  // Only the lessons of the level the student is on now.
  const levelLessonIds = new Set(path.lessons.map((l) => l.lessonId).filter(Boolean) as string[]);
  const studied = (mine ?? []).filter(
    (l) => Boolean(l.completed_at) && levelLessonIds.has(l.lesson_id),
  );

  const { data: latest } = useQuery({
    queryKey: ["progress-latest", profile?.id, profile?.level],
    // The compact Dashboard card reads the evidence-based skills instead.
    enabled: !compact && !!profile,
    queryFn: async () => {
      const { data } = await supabase
        .from("progress")
        .select("*")
        .eq("user_id", profile!.id)
        .eq("level", profile!.level)
        .order("recorded_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data;
    },
  });

  // Dashboard card: the same per-skill evidence "Today's priority" is decided
  // from (shared cache with the EVO card), never the old best-ever scores.
  const { data: nextStep, isLoading: skillsLoading } = useNextStep({
    enabled: compact && !!profile,
  });
  // Learning is continuous (user decision): the card keeps each skill's latest
  // score across levels; one level's own numbers are looked up in My Progress.
  const meterRows = skillMeterRows(nextStep?.skills, nextStep?.prioritySkill);

  const skills = [
    {
      label: "Reading",
      value: latest?.reading_score ?? 0,
      icon: BookOpen,
    },
    {
      label: "Listening",
      value: latest?.listening_score ?? 0,
      icon: Headphones,
    },
    {
      label: "Writing",
      value: latest?.writing_score ?? 0,
      icon: PenLine,
    },
    {
      label: "Speaking",
      value: latest?.speaking_score ?? 0,
      icon: Mic,
    },
  ];

  const download = async () => {
    if (!profile) return;
    setDownloading(true);
    try {
      const { downloadDailyReport } = await import("@/lib/dailyReport");
      const saved = await downloadDailyReport(profile.id, {
        name: profile.name,
        level: profile.level,
        lessonIds: studied.map((l) => l.lesson_id),
      });
      if (saved) toast.success(t("Your study content is downloading."));
      else
        toast.info(
          t(
            "Downloads are blocked inside the editor preview. Open the app in its own browser tab and tap the button again.",
          ),
        );
    } catch {
      toast.error(t("Could not build your summary. Please try again."));
    } finally {
      setDownloading(false);
    }
  };

  const corePct = path.coreTotal ? Math.round((path.coreCompleted / path.coreTotal) * 100) : 0;

  const content = (
    <>
      <h2 id="path-progress-heading" className="text-xl font-semibold">
        Your progress
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        <span>Your English level</span>
        <span> · </span>
        <span className="uppercase">{path.level}</span>
        <span> · </span>
        <span>Lesson</span> <span>{path.coreCompleted}</span> <span>of</span>{" "}
        <span>{path.coreTotal}</span> <span>completed</span>
      </p>
      {path.next ? (
        <p className="mt-3 text-sm">
          <span>Next lesson:</span> {path.next.title}
        </p>
      ) : (
        <p className="mt-3 text-sm">
          <span>You finished every lesson. Take the Final Test to move up a level.</span>
        </p>
      )}
      <div className="mt-4">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">Completed</span>
          <span className="text-muted-foreground">{corePct}%</span>
        </div>
        <Progress value={corePct} className="mt-2 h-2" />
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {skills.map((s) => (
          <div key={s.label}>
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">{s.label}</span>
              <span className="text-muted-foreground">{s.value}%</span>
            </div>
            <Progress value={s.value} className="mt-2 h-2" />
          </div>
        ))}
      </div>

      {!latest && (
        <p className="mt-5 text-sm text-muted-foreground">
          Finish your first conversation or writing task to unlock your scores.
        </p>
      )}

      {studied.length > 0 && (
        <Button
          variant="outline"
          size="sm"
          className="mt-5"
          onClick={() => void download()}
          disabled={downloading}
        >
          {downloading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Download className="size-4" />
          )}
          Download your progress
        </Button>
      )}
    </>
  );

  if (compact) {
    return (
      <section
        className="card-soft flex h-full min-w-0 flex-col p-3 max-lg:py-2.5 xl:p-4"
        aria-labelledby="skills-progress-heading"
      >
        <div className="flex min-h-[1.65rem] items-center gap-2 xl:mt-1">
          <BarChart3
            className="size-[1.65rem] text-dashboard-cyan"
            strokeWidth={2.6}
            aria-hidden="true"
          />
          <h2 id="skills-progress-heading" className="font-display text-sm font-semibold">
            {/* Home in layers (owner request, 2026-12-13): after today's
                mission and today's progress, each skill opens its practice. */}
            {t("Practise by skill")}
          </h2>
          {/* Desktop: a reminder that the scores carry on across levels, in the
              header so the card keeps its height. My Progress says it in full. */}
          {/* Phones hide the header's level card, so the level the scores
              belong to sits here; it opens the learning path. */}
          {profile?.level && (
            <Link
              to="/learning"
              aria-label={`${t("Level")} ${t(findLevel(profile.level).label)}`}
              className="ml-auto inline-flex items-center gap-1 rounded-md text-[11px] font-semibold leading-none text-brand-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/60 lg:hidden"
            >
              {/* Same look as Today's Progress "My progress" link beside it. */}
              <GraduationCap className="size-3.5 shrink-0" aria-hidden="true" />
              {/* Just the code on the narrowest phones, so the title keeps one line. */}
              <span className="max-[380px]:hidden">{t("Level")}</span>
              {findLevel(profile.level).value.toUpperCase()}
              <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
            </Link>
          )}
        </div>
        <div className="mt-1.5 grid flex-1 grid-cols-2 content-between gap-1.5 lg:mt-3 lg:grid-cols-1 lg:gap-3 xl:mt-4 xl:gap-2">
          {meterRows.map((row, rowIndex) => {
            const meta = SKILL_META[row.skill as keyof typeof SKILL_META];
            const tone = STATUS_TONE[row.status];
            const Icon = meta.icon;
            const basis =
              row.evidenceCount > 0
                ? lang === "pt"
                  ? `Com base em ${row.evidenceCount} ${row.evidenceCount === 1 ? "evidência" : "evidências"}`
                  : `Based on ${row.evidenceCount} ${row.evidenceCount === 1 ? "piece" : "pieces"} of evidence`
                : t("Practise this skill to measure it.");
            return (
              <Link
                key={row.skill}
                to={meta.to}
                title={basis}
                aria-label={`${t("Practise")}: ${t(meta.label)}`}
                data-testid={`practise-${row.skill}`}
                className={`grid min-w-0 grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-1.5 gap-y-1 rounded-xl bg-white/[0.03] px-2 py-1.5 text-xs ring-1 ring-inset ring-white/[0.06] transition-colors active:bg-white/[0.06] any-hover:bg-white/[0.06] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-green/60 lg:-mx-1.5 lg:grid-cols-[1.5rem_4.25rem_minmax(0,1fr)_2.25rem_4.75rem] lg:gap-2 lg:rounded-lg lg:bg-transparent lg:px-1.5 lg:py-0 lg:ring-0 sm:gap-2.5 ${rowIndex === meterRows.length - 1 ? "max-lg:col-span-2" : ""}`}
              >
                <Icon
                  className="size-5 text-foreground/70 lg:size-[1.65rem]"
                  strokeWidth={2.5}
                  aria-hidden="true"
                />
                <span className="break-words font-medium leading-tight">{t(meta.label)}</span>
                {/* Never measured: an empty bar and no number (user request);
                    the "No data" badge says why. */}
                <Progress
                  value={row.value ?? 0}
                  fillIn
                  aria-label={t(meta.label)}
                  className={`bg-secondary/80 max-lg:order-4 max-lg:col-span-2 max-lg:h-1.5 ${RING_STROKE_BAR} ${tone.bar}`}
                />
                <span className="text-right font-semibold text-foreground max-lg:order-3">
                  {skillsLoading ? "…" : row.value === null ? "" : `${row.value}%`}
                </span>
                <span
                  // Phones: a lighter badge, so it never outweighs the bar (user request).
                  className={`rounded-full px-1.5 py-0.5 text-center text-[9.5px] font-medium leading-tight max-lg:order-5 lg:py-1 lg:text-[10px] lg:font-semibold ${tone.badge}`}
                >
                  {t(STATUS_LABEL[row.status])}
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    );
  }

  if (embedded) {
    return (
      <section className="min-w-0" aria-labelledby="path-progress-heading">
        {content}
      </section>
    );
  }

  return (
    <section
      className="card-soft bg-card p-6 text-card-foreground"
      aria-labelledby="path-progress-heading"
    >
      {content}
    </section>
  );
}

const SKILL_META = {
  listening: { label: "Listening", icon: Headphones, to: "/listening" },
  speaking: { label: "Speaking", icon: Mic, to: "/coach" },
  reading: { label: "Reading", icon: BookOpenText, to: "/reading" },
  writing: { label: "Writing", icon: PenLine, to: "/writing" },
  grammar: { label: "Grammar", icon: GraduationCap, to: "/teacher" },
} as const;

const STATUS_LABEL: Record<SkillMeterStatus, string> = {
  priority: "Priority",
  strong: "Strong",
  on_track: "Good",
  needs_work: "Needs work",
  not_measured: "No data",
};

/**
 * Desktop bars as thick as the Your learning rhythm ring (user request): its
 * stroke is 11 of 96 units, so 11 px on the 96 px ring and 13.75 px on the
 * 120 px ring from 2xl. Phones keep the thinner bar.
 */
const RING_STROKE_BAR = "h-2.5 lg:h-[11px] 2xl:h-[13.75px]";

const STATUS_TONE: Record<SkillMeterStatus, { bar: string; badge: string }> = {
  // One hue per status, and only on the bar and badge: the priority skill is
  // the single solid warm badge, so it stands apart from "Needs work".
  priority: {
    bar: "[&>div]:bg-dashboard-coral",
    badge: "bg-dashboard-coral text-[oklch(0.2_0.05_40)]",
  },
  strong: { bar: "[&>div]:bg-success", badge: "bg-success/15 text-success" },
  on_track: {
    bar: "[&>div]:bg-dashboard-blue",
    // Light blue with a thin outline, so "Good" reads on the dark card without
    // looking like a navy pill or competing with Priority (user request).
    badge: "bg-sky-400/10 text-sky-300 ring-1 ring-inset ring-sky-400/45",
  },
  needs_work: {
    bar: "[&>div]:bg-warning",
    badge: "bg-warning/15 text-warning",
  },
  not_measured: {
    bar: "",
    badge: "bg-secondary text-muted-foreground",
  },
};
