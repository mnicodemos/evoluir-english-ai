import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

import { CORE_UNITS_PER_LEVEL, getUnits } from "../../src/lib/curriculum";

/**
 * What the screens show must equal what is saved (reliability request,
 * 2026-12-11): plan, name, theme, weekly XP and completed lessons, after
 * switching PT/EN, reloading, and signing out and in again, for a Premium and
 * a free account, on the side badge, the subscription page, the learning path
 * and the league. No transient wrong plan or name may ever be painted.
 *
 * Accounts: E2E_PREMIUM_EMAIL / E2E_PREMIUM_PASSWORD and E2E_FREE_EMAIL /
 * E2E_FREE_PASSWORD (the internal test accounts B1 or C1, and A1, A2, B2 or C2).
 * Read-only: it changes nothing in the accounts.
 */
const ACCOUNTS = [
  {
    label: "Premium",
    email: process.env["E2E_PREMIUM_EMAIL"],
    password: process.env["E2E_PREMIUM_PASSWORD"],
    premium: true,
  },
  {
    label: "free",
    email: process.env["E2E_FREE_EMAIL"],
    password: process.env["E2E_FREE_PASSWORD"],
    premium: false,
  },
] as const;

const supabaseUrl = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"];
const supabaseKey =
  process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];

type Saved = {
  name: string;
  plan: "premium" | "free";
  theme: string;
  weekXp: number;
  lessons: string;
};

/** The account's saved state, read with its own session (RLS as the student). */
async function readSaved(email: string, password: string): Promise<Saved> {
  if (!supabaseUrl || !supabaseKey) throw new Error("SUPABASE_URL and key are required.");
  const client = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
  const { data: auth, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !auth.user) throw new Error(`Could not sign in the test account: ${error?.message}`);
  const userId = auth.user.id;
  const [profile, preferences, entitlement, league, lessons, mine] = await Promise.all([
    client.from("profiles").select("name, email, level").eq("id", userId).single(),
    client
      .from("learning_profile")
      .select("learning_preferences")
      .eq("user_id", userId)
      .maybeSingle(),
    client.rpc("has_active_entitlement", { _user_id: userId, _feature: "ai_teacher" }),
    client.rpc("weekly_league"),
    client.from("lessons").select("id, curriculum_key").not("curriculum_key", "is", null),
    client.from("user_lessons").select("lesson_id, completed_at").eq("user_id", userId),
  ]);
  if (profile.error) throw new Error(profile.error.message);
  const level = String(profile.data.level ?? "a1").toLowerCase();
  const core = getUnits(level)
    .filter((unit) => unit.unit <= CORE_UNITS_PER_LEVEL)
    .flatMap((unit) => unit.lessons.map((lesson) => lesson.key));
  const idByKey = new Map(
    (lessons.data ?? []).map((row) => [String(row.curriculum_key), String(row.id)]),
  );
  const done = new Set(
    (mine.data ?? []).filter((row) => row.completed_at).map((row) => String(row.lesson_id)),
  );
  const completed = core.filter((key) => done.has(idByKey.get(key) ?? "")).length;
  const saved = (preferences.data?.learning_preferences ?? {}) as Record<string, unknown>;
  const theme = saved["app_theme"] === "google-dark" ? "google-dark" : "classic";
  const me = ((league.data ?? []) as Array<{ is_me: boolean; xp: number }>).find(
    (row) => row.is_me,
  );
  await client.auth.signOut({ scope: "local" });
  return {
    name: String(profile.data.name || profile.data.email || "User").split(/\s+/)[0] ?? "",
    plan: entitlement.data === true ? "premium" : "free",
    theme,
    weekXp: me?.xp ?? 0,
    lessons: `${completed}/${core.length}`,
  };
}

/** Records every plan and name the side card ever paints, from the first frame. */
async function watchProfileCard(page: Page) {
  await page.addInitScript(() => {
    const seen = { plan: new Set<string>(), name: new Set<string>() };
    (window as unknown as { __seen: typeof seen }).__seen = seen;
    const read = () => {
      for (const kind of ["plan", "name"] as const) {
        document.querySelectorAll(`[data-testid="profile-${kind}"]`).forEach((node) => {
          // The plan is read from its language-independent mark ("Free" reads
          // "Gratuito" in Portuguese); the name is the text itself.
          const text =
            kind === "plan"
              ? (node.getAttribute("data-plan") ?? "")
              : (node.textContent ?? "").trim();
          if (text) seen[kind].add(text);
        });
      }
    };
    new MutationObserver(read).observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });
}

async function painted(page: Page) {
  return page.evaluate(() => {
    const seen = (window as unknown as { __seen: { plan: Set<string>; name: Set<string> } }).__seen;
    return { plan: [...seen.plan], name: [...seen.name] };
  });
}

async function signInUi(page: Page, email: string, password: string) {
  await page.goto("/auth", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => {
      const form = document.querySelector("form");
      return !!form && Object.keys(form).some((key) => key.startsWith("__react"));
    },
    undefined,
    { timeout: 20_000 },
  );
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}

/** Every screen that shows saved state, compared with the database. */
async function expectScreensMatch(page: Page, saved: Saved, step: string) {
  const plan = page.getByTestId("profile-plan").filter({ visible: true }).first();
  const name = page.getByTestId("profile-name").filter({ visible: true }).first();

  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  await expect(plan, `${step}: side badge on the Dashboard`).toHaveAttribute(
    "data-plan",
    saved.plan,
    {
      timeout: 20_000,
    },
  );
  await expect(name, `${step}: name on the Dashboard`).toHaveText(saved.name);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset["appTheme"]), {
      message: `${step}: theme`,
      timeout: 15_000,
    })
    .toBe(saved.theme);

  await page.goto("/premium", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("premium-plan"), `${step}: subscription page`).toHaveAttribute(
    "data-plan",
    saved.plan,
    { timeout: 20_000 },
  );
  await expect(plan, `${step}: side badge on the subscription page`).toHaveAttribute(
    "data-plan",
    saved.plan,
  );

  await page.goto("/learning", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("path-core-progress"), `${step}: completed lessons`).toContainText(
    `${saved.lessons} `,
    { timeout: 20_000 },
  );

  await page.goto("/league", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("league-week-xp"), `${step}: weekly XP`).toHaveText(
    `${saved.weekXp} XP`,
    { timeout: 20_000 },
  );

  // Nothing wrong was painted on the way, not even for a frame.
  const seen = await painted(page);
  expect(seen.plan, `${step}: plans painted on the side card`).toEqual([saved.plan]);
  expect(seen.name, `${step}: names painted on the side card`).toEqual([saved.name]);
}

for (const account of ACCOUNTS) {
  const run = account.email && account.password ? test : test.skip;
  run(`${account.label} account: screens equal the saved state`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop-chromium", "The side card is the desktop sidebar.");
    test.setTimeout(240_000);
    const email = account.email!;
    const password = account.password!;
    const saved = await readSaved(email, password);
    expect(saved.plan, "the account's plan in the database").toBe(
      account.premium ? "premium" : "free",
    );

    await watchProfileCard(page);
    await signInUi(page, email, password);
    await expectScreensMatch(page, saved, "after sign-in (PT)");

    // PT -> EN -> PT with the real button, without a reload.
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    const toggle = page.getByTestId("ui-lang-toggle").filter({ visible: true }).first();
    for (const lang of ["en", "pt", "en"]) {
      await toggle.click();
      await expect
        .poll(() => page.evaluate(() => window.localStorage.getItem("evoluir-ui-lang")))
        .toBe(lang);
      await expect(
        page.getByTestId("profile-plan").filter({ visible: true }).first(),
        `language ${lang}: side badge`,
      ).toHaveAttribute("data-plan", saved.plan);
    }
    await expectScreensMatch(page, saved, "after PT/EN switches (EN)");

    await page.reload({ waitUntil: "domcontentloaded" });
    await expectScreensMatch(page, saved, "after reload");

    // Sign out and in again: nothing from the earlier session may remain.
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page
      .getByRole("button", { name: /^(Sign out|Sair)$/ })
      .filter({ visible: true })
      .first()
      .click();
    await page.waitForURL(/\/(auth)?$|\/auth/, { timeout: 20_000 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset["appTheme"]), {
        message: "signed out: default theme",
      })
      .toBe("classic");
    await signInUi(page, email, password);
    await expectScreensMatch(page, await readSaved(email, password), "after signing in again");
  });
}
