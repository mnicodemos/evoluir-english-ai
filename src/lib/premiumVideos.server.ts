import type { PremiumVideoRow } from "@/lib/premiumVideos";

type Result<T> = Promise<{ data: T | null; error: { message: string; code?: string } | null }>;

export const PREMIUM_VIDEO_COLUMNS = "id, level, title, video_url, created_at";
const PREMIUM_VIDEO_COLUMNS_WITH_ORDER = `${PREMIUM_VIDEO_COLUMNS}, sort_order`;
const PREMIUM_VIDEO_COLUMNS_WITH_KIND = `${PREMIUM_VIDEO_COLUMNS_WITH_ORDER}, kind`;
const PREMIUM_VIDEO_COLUMNS_WITH_COVER = `${PREMIUM_VIDEO_COLUMNS_WITH_KIND}, thumbnail_url`;

/** The premium_level_videos table (migration 0101), not in the generated types yet. */
export async function premiumVideoTable() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const from = supabaseAdmin.from.bind(supabaseAdmin) as unknown as (table: string) => {
    select: (columns: string) => Result<PremiumVideoRow[]>;
    insert: (row: Record<string, unknown>) => Result<null>;
    delete: () => { eq: (column: string, value: string) => Result<null> };
    update: (row: Record<string, unknown>) => {
      eq: (column: string, value: string) => Result<null>;
    };
  };
  return from("premium_level_videos");
}

/**
 * Every extra video row with its kind; before migration 0102 adds the column,
 * the rows are read without it (all regular videos), so the page keeps working.
 */
export async function selectPremiumVideos() {
  const table = await premiumVideoTable();
  const withCover = await table.select(PREMIUM_VIDEO_COLUMNS_WITH_COVER);
  if (!withCover.error) return { ...withCover, kindReady: true };
  const withKind = await table.select(PREMIUM_VIDEO_COLUMNS_WITH_KIND);
  if (!withKind.error) return { ...withKind, kindReady: true };
  const plain = await table.select(PREMIUM_VIDEO_COLUMNS);
  return { ...plain, kindReady: false };
}

/** How many covers one page load asks Vimeo for, and how long it waits for them. */
const COVER_BATCH = 12;
const COVER_WAIT_MS = 3500;

/**
 * Fills the missing covers of the Vimeo videos (migration 0127): asks Vimeo's
 * public oEmbed once per video and stores the link, so later loads read it
 * from the table. A failure leaves the tile on its drawn cover; never throws.
 */
export async function fillVideoCovers(rows: PremiumVideoRow[]): Promise<void> {
  const missing = rows
    .filter((row) => row.thumbnail_url === null && /^https:\/\/vimeo\.com\/\d+/.test(row.video_url))
    .slice(0, COVER_BATCH);
  if (missing.length === 0) return;
  const table = await premiumVideoTable();
  await Promise.all(
    missing.map(async (row) => {
      try {
        const response = await fetch(
          "https://vimeo.com/api/oembed.json?width=540&url=" + encodeURIComponent(row.video_url),
          { signal: AbortSignal.timeout(COVER_WAIT_MS) },
        );
        if (!response.ok) return;
        const cover = ((await response.json()) as { thumbnail_url?: unknown }).thumbnail_url;
        if (typeof cover !== "string" || !/^https:\/\/i\.vimeocdn\.com\//.test(cover)) return;
        const { error } = await table.update({ thumbnail_url: cover }).eq("id", row.id);
        if (!error) row.thumbnail_url = cover;
      } catch {
        // Vimeo did not answer in time: the next load tries again.
      }
    }),
  );
}
