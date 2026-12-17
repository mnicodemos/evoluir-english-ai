/**
 * "Conheça o app" tutorial shorts (owner decision, 2026-12-15): the EVO
 * screen-explainer reels also live inside the app's Shorts, separated by
 * level. The same series is registered for every level (A1-C2) so each
 * student finds the tutorials in their own level's Shorts, in series order,
 * before the Premium shorts. Tutorials are free for every student (they
 * explain the app itself), served as static files from public/ like the
 * home hero video; Premium gating of the other shorts is unchanged.
 * Videos 8 (video call) and 9 (lesson/quiz) were approved on 2026-12-17.
 */
import {
  PREMIUM_VIDEO_LEVELS,
  type PremiumVideo,
  type PremiumVideoLevel,
} from "@/lib/premiumVideos";

export const TUTORIAL_SHORTS: readonly { file: string; title: string }[] = [
  { file: "serie9-1-missao-speaking.mp4", title: "Conheça o app · Sua missão de hoje" },
  { file: "serie9-2-todays-progress.mp4", title: "Conheça o app · Seu progresso do dia" },
  { file: "serie9-3-english-skills.mp4", title: "Conheça o app · Suas habilidades" },
  { file: "serie9-4-ai-speaking.mp4", title: "Conheça o app · Falar com a EVO" },
  { file: "serie9-5-study-plan.mp4", title: "Conheça o app · Seu plano de estudo" },
  { file: "serie9-6-my-progress.mp4", title: "Conheça o app · Minha evolução" },
  { file: "serie9-7-learning-path.mp4", title: "Conheça o app · Sua trilha" },
  { file: "serie9-8-video-call.mp4", title: "Conheça o app · Videochamada com a EVO" },
  {
    file: "serie9-9-academic-vocabulary.mp4",
    title: "Conheça o app · Lição e quiz",
  },
] as const;

export function isTutorialShortId(id: string): boolean {
  return id.startsWith("tutorial-");
}

/** The tutorial series for one level, in series order, free to watch. */
export function tutorialShortsForLevel(level: string): PremiumVideo[] {
  if (!(PREMIUM_VIDEO_LEVELS as readonly string[]).includes(level)) return [];
  return TUTORIAL_SHORTS.map((tutorial, index) => ({
    id: `tutorial-${level}-${index + 1}`,
    level: level as PremiumVideoLevel,
    title: tutorial.title,
    kind: "short" as const,
    createdAt: "2026-12-15T00:00:00.000Z",
    url: `/shorts-tutoriais/${tutorial.file}`,
    sortOrder: index + 1,
    thumbnail: null,
  }));
}
