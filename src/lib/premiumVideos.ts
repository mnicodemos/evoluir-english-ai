/**
 * Premium extra videos (owner decision, 2026-10-31): any number of Vimeo
 * videos per level, each with its own title, not tied to a unit or lesson.
 * Stored in premium_level_videos (migration 0101), read only through the
 * server, which hands out the links only to Premium students.
 */
export const PREMIUM_VIDEO_LEVELS = ["a1", "a2", "b1", "b2", "c1", "c2"] as const;
export type PremiumVideoLevel = (typeof PREMIUM_VIDEO_LEVELS)[number];

/** A regular video or a short (vertical, its own "Shorts" tab; migration 0102). */
export const PREMIUM_VIDEO_KINDS = ["video", "short"] as const;
export type PremiumVideoKind = (typeof PREMIUM_VIDEO_KINDS)[number];

export type PremiumVideoRow = {
  id: string;
  level: string;
  title: string;
  video_url: string;
  created_at: string;
  sort_order?: number | null;
  /** Missing before migration 0102: every row is then a regular video. */
  kind?: string | null;
  /** The video's cover on Vimeo (migration 0127); missing before it. */
  thumbnail_url?: string | null;
};

export type PremiumVideo = {
  id: string;
  level: PremiumVideoLevel;
  title: string;
  kind: PremiumVideoKind;
  createdAt: string;
  /** Null for a free student: the link is handed out only to Premium. */
  url: string | null;
  sortOrder: number;
  /** The video's real cover; shown to free students too (it is not the video). */
  thumbnail: string | null;
};

export function isPremiumVideoLevel(level: string): level is PremiumVideoLevel {
  return (PREMIUM_VIDEO_LEVELS as readonly string[]).includes(level);
}

/** Only a cover served by Vimeo's image host is ever put on the page, at tile size. */
export function coverUrl(value: string | null | undefined): string | null {
  if (!value || !/^https:\/\/i\.vimeocdn\.com\//.test(value)) return null;
  // Vimeo's default cover is a small landscape crop (295x166); the same file
  // at 540 px wide keeps the video's own shape, vertical for a short.
  return value.replace(/-d_\d+x\d+/, "-d_540");
}

/** Rows to the page's list: by level (A1 first), then oldest first within it. */
export function premiumVideoList(rows: PremiumVideoRow[], withLinks: boolean): PremiumVideo[] {
  return rows
    .filter((row) => isPremiumVideoLevel(row.level))
    .sort((a, b) =>
      a.level === b.level
        ? a.created_at.localeCompare(b.created_at)
        : PREMIUM_VIDEO_LEVELS.indexOf(a.level as PremiumVideoLevel) -
          PREMIUM_VIDEO_LEVELS.indexOf(b.level as PremiumVideoLevel),
    )
    .map((row) => ({
      id: row.id,
      level: row.level as PremiumVideoLevel,
      title: row.title,
      kind: row.kind === "short" ? "short" : "video",
      createdAt: row.created_at,
      url: withLinks ? row.video_url : null,
      sortOrder: row.sort_order ?? 0,
      thumbnail: coverUrl(row.thumbnail_url),
    }));
}

/** Every level's Shorts grid and feed show the most recently published first. */
export function shortsNewestFirst(videos: PremiumVideo[]): PremiumVideo[] {
  return [...videos].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const REEL_PATH = /^\/(?:[A-Za-z0-9_.]+\/)?(?:reels?|p)\/([A-Za-z0-9_-]{5,40})\/?/;

/**
 * An Instagram Reel link in one canonical form (owner request, 2026-10-31: the
 * Shorts tab takes Reels), or null: instagram.com/reel/<code>, /reels/<code>,
 * /p/<code> or /<user>/reel/<code>, any query dropped.
 */
export function canonicalReelUrl(input: string): string | null {
  try {
    const parsed = new URL(input.trim());
    if (parsed.protocol !== "https:") return null;
    if (!/^(?:www\.)?instagram\.com$/i.test(parsed.hostname)) return null;
    const code = parsed.pathname.match(REEL_PATH)?.[1];
    return code ? `https://www.instagram.com/reel/${code}/` : null;
  } catch {
    return null;
  }
}

/** The Instagram player of a Reel link (its /embed page), or null for any other link. */
export function reelEmbedUrl(url: string | null | undefined): string | null {
  const canonical = url ? canonicalReelUrl(url) : null;
  return canonical ? `${canonical}embed/` : null;
}
