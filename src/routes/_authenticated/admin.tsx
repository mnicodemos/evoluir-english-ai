// Admin page. Same layout as every other authenticated page (AppShell), with
// server-side authorization through the existing user_roles/has_role authority.
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BookOpen, Bot, Compass, Loader2, Megaphone, ShieldCheck, Users } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { AdminAiUsage } from "@/components/AdminAiUsage";
import { AdminAlerts } from "@/components/AdminAlerts";
import { AdminCreditBalance } from "@/components/AdminCreditBalance";
import { AdminGoals } from "@/components/AdminGoals";
import { AdminMistakeReview } from "@/components/AdminMistakeReview";
import { AdminRetention } from "@/components/AdminRetention";
import { AdminReferrals } from "@/components/AdminReferrals";
import { AdminSpeakingWait } from "@/components/AdminSpeakingWait";
import { AdminCostPerformance } from "@/components/AdminCostPerformance";
import { AdminAiCostByActivity } from "@/components/AdminAiCostByActivity";
import { AdminFinancialProjection } from "@/components/AdminFinancialProjection";
import { AdminPushTest } from "@/components/AdminPushTest";
import { AdminEmailCampaigns } from "@/components/AdminEmailCampaigns";
import { AdminRetentionEmails } from "@/components/AdminRetentionEmails";
import { AdminEmailInbox } from "@/components/AdminEmailInbox";
import { AdminLessonCompare } from "@/components/AdminLessonCompare";
import { AdminLevelIntroVideos } from "@/components/AdminLevelIntroVideos";
import { AdminLessonAudioPrep } from "@/components/AdminLessonAudioPrep";
import { AdminPremiumVideos } from "@/components/AdminPremiumVideos";
import { AdminVideoComments } from "@/components/AdminVideoComments";
import { AdminSummaryVideoManager } from "@/components/AdminSummaryVideoManager";
import { AdminLessonCaptions } from "@/components/AdminLessonCaptions";
import { AdminHomeMedia } from "@/components/AdminHomeMedia";
import { AdminEnglishAdventuresAvatar } from "@/components/AdminEnglishAdventuresAvatar";
import { AdminMusicLibrary } from "@/components/AdminMusicLibrary";
import { AdminAdventureWelcomeAudio } from "@/components/AdminAdventureWelcomeAudio";
import { AdminRecoveryPoints } from "@/components/AdminRecoveryPoints";
import { AdminStudentErrors } from "@/components/AdminStudentErrors";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isAdminUser, listRegisteredUsers } from "@/lib/admin.functions";
import { captureSentryException } from "@/lib/sentry";
import { uiPt } from "@/lib/uiDictionary";
import { useUiLang } from "@/lib/uiLang";

export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (search: Record<string, unknown>) => ({
    ...(search["folder"] === "communication" ? { folder: "communication" as const } : {}),
    ...(search["tab"] === "inbox" ? { tab: "inbox" as const } : {}),
    ...(search["mailbox"] === "support" ? { mailbox: "support" as const } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Admin panel - Evoluir+ English AI" },
      {
        name: "description",
        content: "Registered users, AI usage and cost performance.",
      },
      { property: "og:title", content: "Admin panel - Evoluir+ English AI" },
      { property: "og:description", content: "Registered users, AI usage and cost performance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { lang } = useUiLang();
  const search = Route.useSearch();
  const t = (label: string) => (lang === "pt" ? (uiPt[label] ?? label) : label);
  const navigate = useNavigate();
  const [sentrySent, setSentrySent] = useState(false);
  const [folder, setFolder] = useState<AdminFolder>("students");
  // Read after mount: the server render has no storage.
  useEffect(() => {
    if (search["folder"] === "communication") {
      setFolder("communication");
      return;
    }
    setFolder(readFolder());
  }, [search.folder]);
  const chooseFolder = (value: string) => {
    const next = ADMIN_FOLDERS.some((item) => item.value === value)
      ? (value as AdminFolder)
      : "students";
    setFolder(next);
    try {
      localStorage.setItem(FOLDER_KEY, next);
    } catch {
      // The folder is a convenience; the page works without storage.
    }
  };

  const checkAdmin = useServerFn(isAdminUser);
  const fetchUsers = useServerFn(listRegisteredUsers);

  const adminQuery = useQuery({
    queryKey: ["admin-access"],
    queryFn: () => checkAdmin(),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const usersQuery = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => fetchUsers(),
    enabled: adminQuery.data?.isAdmin === true,
    retry: false,
  });

  // Not an admin: leave the page instead of showing anything.
  useEffect(() => {
    if (adminQuery.data && adminQuery.data.isAdmin !== true) {
      void navigate({ to: "/dashboard", replace: true });
    }
  }, [adminQuery.data, navigate]);

  if (adminQuery.isPending || adminQuery.data?.isAdmin !== true) {
    return (
      <AppShell>
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {t("Loading")}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <h1 className="text-xl font-bold lg:text-3xl">{t("Admin panel")}</h1>

      <div className="mt-3 sm:mt-6">
        <section className="card-soft p-3 sm:p-5">
          <p className="text-xs text-muted-foreground sm:text-sm">
            {t("Registered users")}
            {usersQuery.data ? `: ${usersQuery.data.total}` : ""}
          </p>

          <AdminAlerts />

          {/* Folders by type of control (owner request, 2026-10-29), each with
              its own tabs; the alerts above stay visible in every folder. */}
          <Tabs value={folder} onValueChange={chooseFolder} className="mt-4 min-w-0">
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-6">
              {ADMIN_FOLDERS.map((item) => (
                <TabsTrigger
                  key={item.value}
                  value={item.value}
                  className="flex min-h-10 min-w-0 items-center justify-center gap-1.5 whitespace-normal px-2 py-2 text-center text-[11px] leading-tight sm:text-sm"
                >
                  <item.icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{t(item.label)}</span>
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="students" className="mt-4">
              <FolderTabs
                tabs={[
                  { value: "users", label: t("Users") },
                  { value: "activity", label: t("Student activity") },
                  { value: "retention", label: t("Retention") },
                  { value: "referrals", label: "Indicações" },
                ]}
              >
                <TabsContent value="users" className="mt-4">
                  {usersQuery.isPending ? (
                    <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" />
                      {t("Loading")}
                    </div>
                  ) : usersQuery.isError ? (
                    <p className="py-6 text-sm text-muted-foreground">
                      {t("Could not load the users right now.")}
                    </p>
                  ) : (
                    <div className="max-h-[60vh] overflow-y-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="sticky top-0 bg-background">
                          <tr className="border-b border-border text-xs font-semibold uppercase text-muted-foreground">
                            <th className="py-2 pr-3">{t("Name")}</th>
                            <th className="py-2 pr-3">{t("Email")}</th>
                            <th className="py-2 pr-3">{t("Plan")}</th>
                            <th className="py-2 pr-3">{t("Signed up")}</th>
                            <th className="py-2">{t("Member for")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {usersQuery.data?.users.map((user, index) => (
                            <tr
                              key={`${user.email}-${index}`}
                              className="border-b border-border/60"
                            >
                              <td className="py-2 pr-3 font-medium">{user.name}</td>
                              <td className="py-2 pr-3 text-muted-foreground">{user.email}</td>
                              <td className="py-2 pr-3">
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${user.plan === "premium" ? "bg-warning/15 text-warning" : "bg-secondary text-muted-foreground"}`}
                                >
                                  {user.plan === "premium" ? "Premium" : "Free"}
                                </span>
                                {user.campaign ? (
                                  <span className="ml-1.5 text-[11px] text-muted-foreground">
                                    {t("launch campaign")}
                                  </span>
                                ) : null}
                                {user.premiumUntil ? (
                                  <span className="block text-[11px] text-muted-foreground">
                                    {t("until")}{" "}
                                    {new Date(user.premiumUntil).toLocaleDateString("pt-BR")}
                                  </span>
                                ) : null}
                              </td>
                              <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">
                                {new Date(user.createdAt).toLocaleDateString("pt-BR")}
                              </td>
                              <td className="py-2 whitespace-nowrap text-muted-foreground">
                                {memberFor(user.createdAt, lang)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </TabsContent>
                <TabsContent value="activity" className="mt-4">
                  {usersQuery.isPending ? (
                    <div className="py-6 text-sm text-muted-foreground">{t("Loading")}</div>
                  ) : usersQuery.isError ? (
                    <p className="py-6 text-sm text-muted-foreground">
                      {t("Could not load the users right now.")}
                    </p>
                  ) : (
                    <div className="max-h-[60vh] overflow-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="sticky top-0 bg-background">
                          <tr className="border-b border-border text-xs font-semibold uppercase text-muted-foreground">
                            <th className="py-2 pr-3">{t("Student")}</th>
                            <th className="py-2 pr-3">{t("Last login")}</th>
                            <th className="py-2 pr-3">{t("Current level")}</th>
                            <th className="py-2">{t("Time in last login")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {usersQuery.data?.users.map((user) => (
                            <tr key={user.id} className="border-b border-border/60">
                              <td className="py-2 pr-3">
                                <span className="block font-medium">{user.name}</span>
                                <span className="text-xs text-muted-foreground">{user.email}</span>
                              </td>
                              <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">
                                {user.lastLoginAt
                                  ? new Date(user.lastLoginAt).toLocaleString(
                                      lang === "pt" ? "pt-BR" : "en-US",
                                    )
                                  : "—"}
                              </td>
                              <td className="py-2 pr-3 font-medium">{user.currentLevel ?? "—"}</td>
                              <td className="py-2 text-muted-foreground">
                                {user.lastLoginDurationMinutes == null
                                  ? t("Not tracked yet")
                                  : `${user.lastLoginDurationMinutes} min`}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </TabsContent>
                <TabsContent value="retention">
                  <AdminRetention />
                  <AdminGoals />
                  <AdminMistakeReview />
                </TabsContent>
                <TabsContent value="referrals">
                  <AdminReferrals />
                </TabsContent>
              </FolderTabs>
            </TabsContent>

            <TabsContent value="ai" className="mt-4">
              <AdminCreditBalance />
              <FolderTabs
                tabs={[
                  { value: "usage", label: t("AI Usage") },
                  { value: "cost", label: t("Cost & Performance") },
                  { value: "financial", label: t("Financial projections") },
                ]}
              >
                <TabsContent value="usage">
                  <AdminAiUsage />
                </TabsContent>
                <TabsContent value="cost">
                  <AdminSpeakingWait />
                  <AdminCostPerformance />
                </TabsContent>
                <TabsContent value="activity-cost">
                  <AdminAiCostByActivity />
                </TabsContent>
                <TabsContent value="financial">
                  <AdminFinancialProjection />
                </TabsContent>
              </FolderTabs>
            </TabsContent>

            <TabsContent value="content" className="mt-4">
              <FolderTabs
                tabs={[
                  { value: "summary-videos", label: t("Summary videos") },
                  { value: "home", label: t("Home images") },
                  { value: "adventures", label: t("English Adventures") },
                  { value: "music", label: t("Music") },
                  { value: "lesson-test", label: t("Lesson test") },
                ]}
              >
                <TabsContent value="summary-videos">
                  <AdminLevelIntroVideos />
                  <AdminPremiumVideos />
                  <AdminVideoComments />
                  <AdminSummaryVideoManager />
                  <AdminLessonCaptions />
                </TabsContent>
                <TabsContent value="home">
                  <AdminHomeMedia />
                </TabsContent>
                <TabsContent value="adventures">
                  <section className="card-soft p-3 sm:p-5">
                    <AdminEnglishAdventuresAvatar />
                  </section>
                </TabsContent>
                <TabsContent value="music">
                  <section className="card-soft p-3 sm:p-5">
                    <AdminMusicLibrary />
                    <AdminAdventureWelcomeAudio />
                  </section>
                </TabsContent>
                <TabsContent value="lesson-test">
                  <AdminLessonAudioPrep />
                  <AdminLessonCompare />
                </TabsContent>
              </FolderTabs>
            </TabsContent>

            <TabsContent value="communication" className="mt-4">
              <FolderTabs
                key={search["tab"] ?? "default"}
                {...(search["tab"] === "inbox" ? { defaultValue: "inbox" } : {})}
                tabs={[
                  { value: "push", label: t("Push") },
                  { value: "emails", label: t("Email campaigns") },
                  { value: "inbox", label: t("Inbox") },
                ]}
              >
                <TabsContent value="push">
                  <AdminPushTest />
                </TabsContent>
                <TabsContent value="emails">
                  <AdminEmailCampaigns />
                  <AdminRetentionEmails />
                </TabsContent>
                <TabsContent value="inbox">
                  <AdminEmailInbox
                    initialMailbox={search["mailbox"] === "support" ? "support" : "contact"}
                  />
                </TabsContent>
              </FolderTabs>
            </TabsContent>

            <TabsContent value="system" className="mt-4">
              <FolderTabs
                tabs={[
                  { value: "student-errors", label: "Erros dos alunos" },
                  { value: "recovery", label: t("Recovery points") },
                  { value: "sentry", label: t("Error monitoring") },
                ]}
              >
                <TabsContent value="student-errors">
                  <AdminStudentErrors />
                </TabsContent>
                <TabsContent value="recovery">
                  <AdminRecoveryPoints />
                </TabsContent>
                <TabsContent value="sentry" className="mt-4">
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        captureSentryException(new Error("Teste do Sentry pelo painel de admin"));
                        setSentrySent(true);
                      }}
                    >
                      {t("Send test error to Sentry")}
                    </Button>
                    {sentrySent ? (
                      <span className="text-sm text-muted-foreground" role="status">
                        {t("Test error sent")}
                      </span>
                    ) : null}
                  </div>
                </TabsContent>
              </FolderTabs>
            </TabsContent>
          </Tabs>
        </section>
      </div>
    </AppShell>
  );
}

const ADMIN_FOLDERS = [
  { value: "students", label: "Students", icon: Users },
  { value: "ai", label: "AI and costs", icon: Bot },
  { value: "content", label: "Content", icon: BookOpen },
  { value: "communication", label: "Communication", icon: Megaphone },
  { value: "system", label: "System", icon: ShieldCheck },
] as const;

type AdminFolder = (typeof ADMIN_FOLDERS)[number]["value"];

const FOLDER_KEY = "evoluir-admin-folder";

/** The folder opened last on this device, else Students. */
function readFolder(): AdminFolder {
  try {
    const saved = localStorage.getItem(FOLDER_KEY);
    return ADMIN_FOLDERS.find((item) => item.value === saved)?.value ?? "students";
  } catch {
    return "students";
  }
}

/** The tabs inside one Admin folder; a folder with one tab shows no tab row. */
function FolderTabs({
  tabs,
  children,
  defaultValue,
}: {
  tabs: { value: string; label: string }[];
  children: ReactNode;
  defaultValue?: string;
}) {
  return (
    <Tabs defaultValue={defaultValue ?? tabs[0]!.value} className="min-w-0">
      {tabs.length > 1 ? (
        <TabsList className="flex h-auto w-full flex-wrap gap-1 sm:w-auto">
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className="min-h-9 min-w-0 flex-[1_1_calc(50%-0.25rem)] whitespace-normal break-words px-2 py-1.5 text-center text-[11px] leading-tight sm:flex-none sm:px-3 sm:text-sm"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      ) : null}
      {children}
    </Tabs>
  );
}

/** "Today", "3 days", "2 months", "1 year" since signing up. */
function memberFor(createdAt: string, lang: string, now = new Date()) {
  const days = Math.max(
    0,
    Math.floor((now.getTime() - new Date(createdAt).getTime()) / 86_400_000),
  );
  const pt = lang === "pt";
  if (days === 0) return pt ? "Hoje" : "Today";
  if (days < 30)
    return pt ? `${days} ${days === 1 ? "dia" : "dias"}` : `${days} ${days === 1 ? "day" : "days"}`;
  const months = Math.floor(days / 30);
  if (months < 12)
    return pt
      ? `${months} ${months === 1 ? "mês" : "meses"}`
      : `${months} ${months === 1 ? "month" : "months"}`;
  const years = Math.floor(days / 365);
  return pt
    ? `${years} ${years === 1 ? "ano" : "anos"}`
    : `${years} ${years === 1 ? "year" : "years"}`;
}
