import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Footer } from "@/components/Footer";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import evoImage from "@/assets/evo-landing.webp";
import { EvoAvatar } from "@/components/EvoAvatar";
import { GOOGLE_SIGN_IN_ENABLED } from "@/lib/authProviders";
import { authErrorMessage } from "@/lib/authErrors";
import { validSignupPassword } from "@/lib/signupPassword";
import { bumpLandingStat } from "@/lib/landingStats";
import { uiPt } from "@/lib/uiDictionary";
import { useAppTheme } from "@/lib/appTheme";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

const searchSchema = z.object({ mode: z.enum(["signin", "signup", "forgot"]).optional() });

/** Seconds before another confirmation or reset e-mail can be requested. */
const RESEND_SECONDS = 60;

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Entrar | English AI" },
      { name: "description", content: "Entre ou crie sua conta na English AI." },
      { property: "og:title", content: "Entrar | English AI" },
      { property: "og:description", content: "Entre ou crie sua conta na English AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  // The sign-in page is always in Portuguese, like the public home (owner
  // request, 2026-12-11): the saved English choice applies only inside the app.
  const lang = "pt" as const;
  const { theme } = useAppTheme();
  const isGoogleDark = theme === "google-dark";
  const t = (label: string) => uiPt[label] ?? label;
  const [googleLoading, setGoogleLoading] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">(
    search.mode === "signup" ? "signup" : "signin",
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [forgot, setForgot] = useState(search.mode === "forgot");
  const [resetSent, setResetSent] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!forgot && mode === "signup" && !validSignupPassword(password)) {
      setPasswordError(true);
      return;
    }
    setPasswordError(false);
    setLoading(true);
    try {
      if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setResetSent(true);
        setSent(true);
        setResendIn(RESEND_SECONDS);
        return;
      }
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { name } },
        });
        if (error) throw error;
        // Completed signup, counted with the visit source of this session
        // (bio link measurement). An already-registered e-mail answers with
        // a user without identities and is not a new signup.
        if (data.user?.identities?.length) bumpLandingStat("signup");
        if (!data.session) {
          setSent(true);
          setResendIn(RESEND_SECONDS);
          return;
        }
        navigate({ to: "/onboarding", replace: true });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setNeedsConfirmation(
            error.code === "email_not_confirmed" || /not confirmed/i.test(error.message),
          );
          throw error;
        }
        navigate({ to: "/dashboard", replace: true });
      }
    } catch (err) {
      if (
        mode === "signup" &&
        !forgot &&
        err &&
        typeof err === "object" &&
        "code" in err &&
        err.code === "weak_password"
      ) {
        setPasswordError(true);
      }
      toast.error(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  /** Sends the confirmation or reset e-mail again (Supabase rate-limits it too). */
  async function resend() {
    if (resendIn > 0 || !email) return;
    setLoading(true);
    try {
      const { error } = resetSent
        ? await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: `${window.location.origin}/reset-password`,
          })
        : await supabase.auth.resend({
            type: "signup",
            email,
            options: { emailRedirectTo: window.location.origin },
          });
      if (error) throw error;
      setResendIn(RESEND_SECONDS);
      toast.success(t("Email sent again"));
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  /**
   * One tap with Google through Lovable Cloud's OAuth (owner decision, 2026-10-31).
   * It returns to /auth, which sends a signed-in student to /dashboard (and a new
   * account on to onboarding); returning to /dashboard directly could bounce back
   * here before the session is ready.
   */
  async function signInWithGoogle() {
    setGoogleLoading(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: `${window.location.origin}/auth`,
      // Always let the student pick the account (shared computers, several Google accounts).
      extraParams: { prompt: "select_account" },
    });
    if (result.error) {
      setGoogleLoading(false);
      toast.error(t("We could not sign you in with Google. Please try again."));
      return;
    }
    if (result.redirected) return;
    setGoogleLoading(false);
    void navigate({ to: "/dashboard" });
  }

  function backToSignIn() {
    setSent(false);
    setResetSent(false);
    setForgot(false);
    setNeedsConfirmation(false);
    setMode("signin");
  }

  return (
    <div
      className={`dashboard-shell brand-dashboard-theme public-entry-theme flex min-h-dvh flex-col bg-background text-foreground ${isGoogleDark ? "dark public-soft-theme" : "dark"}`}
    >
      <div className="relative grid flex-1 lg:grid-cols-2">
        {/* Melts into the footer's darker base instead of meeting it on a line. */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent to-[#0B0B0C]"
          aria-hidden="true"
        />
        {/* Premium pass (owner request, 2026-10-31): the same turquoise light as
            the public home's hero, the title in two or three lines over EVO,
            who stands on the panel's base with a studio glow behind her. */}
        {/* One background, like the public home (owner request, 2026-10-31): no
            divider or card fill between the panel and the form; the panel's
            texture and light fade out toward the form over eased stops. */}
        <aside className="relative hidden flex-col overflow-hidden p-10 lg:flex">
          <div
            className="pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_right,black_0%,black_45%,rgba(0,0,0,0.75)_62%,rgba(0,0,0,0.4)_78%,rgba(0,0,0,0.12)_92%,transparent_100%)]"
            aria-hidden="true"
          >
            <div className="absolute inset-0 surface-hero opacity-40" />
            <div className="absolute inset-0 bg-[radial-gradient(60%_55%_at_60%_70%,rgba(20,220,185,0.14),transparent_70%)]" />
          </div>
          <Link to="/" className="relative flex items-center gap-2.5">
            <Logo className="size-10" />
            <span className="font-display font-semibold">English AI</span>
          </Link>
          <div className="relative mt-10 max-w-lg">
            <h2 className="text-3xl font-bold leading-tight text-foreground xl:text-4xl">
              {t("Your English teacher is waiting for you.")}
            </h2>
            <p className="mt-4 max-w-md text-muted-foreground">
              {t("Conversation, writing and vocabulary practice with feedback in seconds.")}
            </p>
          </div>
          <div className="relative mt-auto flex flex-1 items-end justify-center">
            <div
              className="absolute bottom-[12%] left-1/2 h-2/3 w-2/3 -translate-x-1/2 rounded-full bg-primary/15 blur-[90px]"
              aria-hidden="true"
            />
            <img
              src={evoImage}
              alt=""
              width={848}
              height={1264}
              className="relative -mb-10 max-h-[min(58dvh,30rem)] w-auto object-contain object-bottom drop-shadow-2xl"
            />
          </div>
        </aside>

        <main className="relative flex items-start justify-center overflow-hidden px-5 py-8 sm:items-center sm:py-14">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_40%_at_50%_0%,rgba(20,220,185,0.10),transparent_75%)] lg:bg-[radial-gradient(55%_45%_at_50%_50%,rgba(20,220,185,0.06),transparent_75%)]"
            aria-hidden="true"
          />
          <div className="relative w-full max-w-sm">
            <Link to="/" className="mb-6 flex items-center gap-2 lg:hidden">
              <Logo className="size-[1.5rem]" />
              <span className="font-display font-semibold">English AI</span>
            </Link>
            {/* Phones have no side panel, so EVO greets here. */}
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <EvoAvatar decorative className="size-12" />
              <p className="text-sm text-muted-foreground">
                {t("EVO is ready for your next conversation.")}
              </p>
            </div>

            <Link
              to="/"
              className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <span aria-hidden="true">←</span> {t("Back to home")}
            </Link>

            {sent ? (
              <div className="card-soft p-7 text-center">
                <h1 className="text-xl font-semibold">{t("Check your email")}</h1>
                <p className="mt-3 text-sm text-muted-foreground">
                  {resetSent ? (
                    <>
                      {t("We sent a password reset link to")} <strong>{email}</strong>.
                    </>
                  ) : (
                    <>
                      {t("We sent a confirmation link to")} <strong>{email}</strong>.{" "}
                      {t("Click it to activate your account, then come back and sign in.")}
                    </>
                  )}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  {t("It can take a few minutes. Check your spam folder too.")}
                </p>
                <Button
                  variant="secondary"
                  className="mt-5 w-full"
                  disabled={loading || resendIn > 0}
                  onClick={() => void resend()}
                >
                  {loading && <Loader2 className="size-4 animate-spin" />}
                  {resendIn > 0 ? (
                    <span>
                      {t("Resend in")} {resendIn}s
                    </span>
                  ) : (
                    t("Resend email")
                  )}
                </Button>
                <Button variant="outline" className="mt-3 w-full" onClick={backToSignIn}>
                  {t("Back to sign in")}
                </Button>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-6 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-7">
                <h1 className="text-2xl font-bold">
                  {t(
                    forgot
                      ? "Reset your password"
                      : mode === "signup"
                        ? "Create your account"
                        : "Good to have you back",
                  )}
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  {forgot
                    ? t("Enter your email and we'll send you a link to create a new password.")
                    : mode === "signup"
                      ? t("Two minutes to set up your personal learning plan.")
                      : t("Sign in to continue your streak.")}
                </p>

                {GOOGLE_SIGN_IN_ENABLED && !forgot && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      className="mt-6 w-full gap-2.5 border-white/15 bg-white/[0.04] hover:bg-white/[0.08]"
                      disabled={loading || googleLoading}
                      onClick={() => void signInWithGoogle()}
                    >
                      {googleLoading ? <Loader2 className="size-5 animate-spin" /> : <GoogleMark />}
                      {t("Continue with Google")}
                    </Button>
                    <div className="mt-5 flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="h-px flex-1 bg-border" aria-hidden="true" />
                      {t("or with your email")}
                      <span className="h-px flex-1 bg-border" aria-hidden="true" />
                    </div>
                  </>
                )}
                <form
                  onSubmit={onSubmit}
                  className={
                    GOOGLE_SIGN_IN_ENABLED && !forgot ? "mt-5 space-y-4" : "mt-7 space-y-4"
                  }
                >
                  {mode === "signup" && !forgot && (
                    <div className="space-y-2">
                      <Label htmlFor="name">{t("Your name")}</Label>
                      <Input
                        id="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        autoComplete="name"
                        className="scroll-mt-20"
                        placeholder={t("Como você quer ser chamado")}
                        required
                      />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="email">{t("Email")}</Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      inputMode="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="scroll-mt-20"
                      placeholder={t("seu@email.com")}
                      required
                    />
                  </div>
                  {!forgot && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <Label htmlFor="password">{t("Password")}</Label>
                        {mode === "signin" && (
                          <button
                            type="button"
                            className="text-xs font-medium text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
                            onClick={() => setForgot(true)}
                          >
                            {t("Forgot my password")}
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (passwordError && validSignupPassword(e.target.value))
                              setPasswordError(false);
                          }}
                          placeholder={t(mode === "signup" ? "Create a password" : "Your password")}
                          minLength={6}
                          required
                          autoComplete={mode === "signup" ? "new-password" : "current-password"}
                          aria-describedby={
                            mode === "signup"
                              ? passwordError
                                ? "password-hint password-error"
                                : "password-hint"
                              : undefined
                          }
                          aria-invalid={mode === "signup" && passwordError}
                          className="scroll-mt-20 pr-12"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={t(showPassword ? "Hide password" : "Show password")}
                          className="absolute inset-y-0 right-0 flex min-w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                        >
                          {showPassword ? (
                            <EyeOff className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </button>
                      </div>
                      {mode === "signup" && (
                        <p id="password-hint" className="text-xs text-muted-foreground">
                          {t("At least 6 characters, including letters and numbers.")}
                        </p>
                      )}
                      {mode === "signup" && passwordError && (
                        <p id="password-error" role="alert" className="text-xs text-destructive">
                          {t("Use at least 6 characters, including letters and numbers.")}
                        </p>
                      )}
                    </div>
                  )}
                  <Button type="submit" className="w-full" size="lg" disabled={loading}>
                    {loading && <Loader2 className="size-4 animate-spin" />}
                    {t(
                      forgot
                        ? "Send reset link"
                        : mode === "signup"
                          ? "Start my evolution"
                          : "Sign in",
                    )}
                  </Button>
                  {needsConfirmation && mode === "signin" && !forgot && (
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full"
                      disabled={loading || resendIn > 0 || !email}
                      onClick={() => void resend()}
                    >
                      {resendIn > 0 ? (
                        <span>
                          {t("Resend in")} {resendIn}s
                        </span>
                      ) : (
                        t("Resend confirmation email")
                      )}
                    </Button>
                  )}
                  {mode === "signup" && !forgot ? (
                    <p className="text-center text-xs leading-relaxed text-muted-foreground">
                      {t("By creating an account, you agree to the")}{" "}
                      <Link
                        to="/terms"
                        className="font-medium text-foreground underline underline-offset-4"
                      >
                        {t("Terms of Use")}
                      </Link>{" "}
                      {t("and the")}{" "}
                      <Link
                        to="/privacy"
                        className="font-medium text-foreground underline underline-offset-4"
                      >
                        {t("Privacy Policy")}
                      </Link>
                      .
                    </p>
                  ) : null}
                </form>

                {forgot ? (
                  <p className="mt-6 text-center text-sm">
                    <button
                      type="button"
                      className="font-medium text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
                      onClick={backToSignIn}
                    >
                      {t("Back to sign in")}
                    </button>
                  </p>
                ) : (
                  <p className="mt-6 text-center text-sm text-muted-foreground">
                    {t(mode === "signup" ? "Already have an account?" : "New here?")}{" "}
                    <button
                      type="button"
                      className="font-medium text-foreground underline underline-offset-4"
                      onClick={() => {
                        setNeedsConfirmation(false);
                        setMode(mode === "signup" ? "signin" : "signup");
                      }}
                    >
                      {t(mode === "signup" ? "Sign in" : "Create an account")}
                    </button>
                  </p>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
      <Footer minimal leftAligned lang={lang} />
    </div>
  );
}

/** Google's four-colour "G", drawn inline (no external request). */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}
