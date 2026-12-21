/**
 * Christmas shorts (owner decision, 2026-12-16): the approved daily
 * Christmas reels also live inside the app. The app has no internal
 * Stories, so they join the Shorts, separated by level like the
 * "Conheça o app" tutorials: the same series is registered for every
 * level (A1-C2), free for every student, before the Premium shorts.
 * Videos are stored base64-encoded in src/assets/shorts-natal and
 * emitted as /shorts-natal/<file>.mp4 at build time (vite.config.ts).
 *
 * Daily 18h routine: after Marcelo approves that day's Christmas reel
 * (identity intact in every segment, mouth synced with speech — never
 * a rejected/drifted version), add its optimized 720x1280 mp4 as
 * src/assets/shorts-natal/natal-AAAA-MM-DD.mp4.b64 and one entry below,
 * via PR; production publication stays Marcelo's step.
 */
import {
  PREMIUM_VIDEO_LEVELS,
  type PremiumVideo,
  type PremiumVideoLevel,
} from "@/lib/premiumVideos";

export const CHRISTMAS_SHORTS: readonly {
  file: string;
  title: string;
  date: string;
}[] = [
  {
    file: "natal-2026-12-15.mp4",
    title: "Natal com a EVO · Wishing you a wonderful Christmas!",
    date: "2026-12-15",
  },
  {
    file: "natal-2026-12-16.mp4",
    title: "Natal com a EVO · I'll spend Christmas with my family",
    date: "2026-12-16",
  },
  {
    file: "natal-2026-12-17.mp4",
    title: "Natal com a EVO · I plan to travel at Christmas",
    date: "2026-12-17",
  },
  {
    file: "natal-2026-12-18.mp4",
    title: "Natal com a EVO · I will attend the Christmas dinner",
    date: "2026-12-18",
  },
  {
    file: "natal-2026-12-19.mp4",
    title: "Natal com a EVO · I will visit my relatives at Christmas",
    date: "2026-12-19",
  },
  {
    file: "natal-2026-12-20.mp4",
    title: "Natal com a EVO · Merry Christmas to you!",
    date: "2026-12-20",
  },
  {
    file: "natal-2026-12-21.mp4",
    title: "Natal com a EVO · Let's have a Christmas party!",
    date: "2026-12-21",
  },
] as const;

export function isChristmasShortId(id: string): boolean {
  return id.startsWith("natal-");
}

/** The Christmas series for one level, newest first, free to watch. */
export function christmasShortsForLevel(level: string): PremiumVideo[] {
  if (!(PREMIUM_VIDEO_LEVELS as readonly string[]).includes(level)) return [];
  return [...CHRISTMAS_SHORTS].reverse().map((short, index) => ({
    id: `natal-${level}-${short.date}`,
    level: level as PremiumVideoLevel,
    title: short.title,
    kind: "short" as const,
    createdAt: `${short.date}T18:00:00.000Z`,
    url: `/shorts-natal/${short.file}`,
    sortOrder: index + 1,
    thumbnail: null,
  }));
}
