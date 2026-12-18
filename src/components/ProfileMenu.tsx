import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Bell,
  Camera,
  Check,
  Copy,
  Loader2,
  MessageCircle,
  UserRound,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import { showAppNotification } from "@/components/ui/AppNotificationToast";
import { useAppTheme } from "@/lib/appTheme";
import { allowFocusInvitationAgain } from "@/lib/focusStudyOffer";

import { AdminPanelButton } from "@/components/AdminPanelButton";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useProfile } from "@/hooks/useProfile";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { supabase } from "@/integrations/supabase/client";
import { useUiLang } from "@/lib/uiLang";
import { uiPt } from "@/lib/uiDictionary";
import { graphitePanelClass } from "@/lib/surfaces";
import { cn } from "@/lib/utils";
import { resolveIsPremium, useMyAccess } from "@/hooks/useMyAccess";
import { useServerFn } from "@tanstack/react-start";
import { isAdminUser } from "@/lib/admin.functions";
import {
  getFocusInvitationEnabled,
  setFocusInvitationEnabled,
  getPushNotificationsEnabled,
  setPushNotificationsEnabled,
} from "@/lib/focusInvitationPreference";
import {
  createWhatsAppStudyLinkCode,
  getWhatsAppStudyConnectionStatus,
} from "@/lib/whatsapp.functions";

/**
 * WhatsApp study integration (Cloud API) — the whole implementation stays in
 * place; only this section's display is hidden from students until the Meta
 * setup is validated (WHATSAPP_STUDY_ENABLED stays off). Flip to true to show
 * it again.
 */
const WHATSAPP_SECTION_VISIBLE = false;

const AVATAR_BUCKET = "avatars";
const MAX_AVATAR_SIZE = 5 * 1024 * 1024;

function translate(label: string, lang: "en" | "pt") {
  return lang === "pt" ? (uiPt[label] ?? label) : label;
}

function initials(name?: string | null, email?: string | null) {
  const source = (name?.trim() || email?.split("@")[0] || "User").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "U";
  const second = parts.length > 1 ? (parts[1]?.[0] ?? "") : (source[1] ?? "");
  const letters = `${first}${second}`;
  return letters.toUpperCase();
}

function extensionFor(file: File) {
  const fromName = file.name.split(".").pop()?.toLowerCase();
  if (fromName && /^[a-z0-9]+$/.test(fromName)) return fromName;
  if (file.type === "image/png") return "png";
  if (file.type === "image/webp") return "webp";
  return "jpg";
}

function maskPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

// The photo's signed link lasts a day and is kept in the browser, so a page
// change or a reload shows the same, already cached image at once instead of
// asking Storage for a new link (a new link means a new download and a blink;
// user report). It is renewed an hour before it expires.
const AVATAR_LINK_SECONDS = 24 * 60 * 60;
const AVATAR_RENEW_MS = 60 * 60 * 1000;
const AVATAR_STORE_KEY = "evoluir-avatar-link";

type StoredAvatarLink = { path: string; url: string; expiresAt: number };

function readStoredAvatarLink(): StoredAvatarLink | null {
  try {
    const raw = window.localStorage.getItem(AVATAR_STORE_KEY);
    const link = raw ? (JSON.parse(raw) as StoredAvatarLink) : null;
    return link && link.expiresAt - AVATAR_RENEW_MS > Date.now() ? link : null;
  } catch {
    return null;
  }
}

function storeAvatarLink(link: StoredAvatarLink) {
  try {
    window.localStorage.setItem(AVATAR_STORE_KEY, JSON.stringify(link));
  } catch {
    // Private mode or blocked storage: the photo still loads, only not cached.
  }
}

function useAvatarUrl(path?: string | null) {
  // Read after mount, so the server's HTML and the first client render agree.
  const [stored, setStored] = useState<StoredAvatarLink | null>(null);
  useEffect(() => setStored(readStoredAvatarLink()), []);
  const query = useQuery<string | null>({
    queryKey: ["avatar-url", path],
    enabled: !!path,
    staleTime: AVATAR_LINK_SECONDS * 1000 - AVATAR_RENEW_MS,
    refetchOnWindowFocus: false,
    // A stored link for this same photo shows it at once, aged by when it was made.
    initialData: () => (stored?.path === path ? stored?.url : undefined),
    initialDataUpdatedAt: () =>
      stored?.path === path && stored ? stored.expiresAt - AVATAR_LINK_SECONDS * 1000 : undefined,
    queryFn: async () => {
      if (!path) return null;
      const { data, error } = await supabase.storage
        .from(AVATAR_BUCKET)
        .createSignedUrl(path, AVATAR_LINK_SECONDS);
      if (error) throw error;
      storeAvatarLink({
        path,
        url: data.signedUrl,
        expiresAt: Date.now() + AVATAR_LINK_SECONDS * 1000,
      });
      return data.signedUrl;
    },
  });
  // While the profile is still loading, the last photo already shows.
  return { data: query.data ?? (path === undefined ? stored?.url : undefined) };
}

/**
 * The round photo with the initials underneath. A plain image over the
 * initials, not Radix's Avatar: that one shows the initials until the image
 * fires its load event again on every mount, so the photo blinked on each page
 * change even when the browser already had it (user report).
 */
function ProfilePhoto({
  src,
  alt,
  className,
  fallbackClassName,
  children,
}: {
  src?: string | undefined;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  children: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return (
    <span
      className={cn(
        "relative flex shrink-0 overflow-hidden rounded-full border border-border bg-muted",
        className,
      )}
    >
      <span
        className={cn(
          "flex size-full items-center justify-center rounded-full bg-accent font-bold text-accent-foreground",
          fallbackClassName,
        )}
      >
        {children}
      </span>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : null}
    </span>
  );
}

export function ProfileMenu({
  className,
  presentation = "icon",
  toolbar,
  onAdminNavigate,
}: {
  className?: string;
  presentation?: "icon" | "dashboard-sidebar" | "mobile-menu";
  /** Desktop sidebar and phone menu: the icon buttons beside the gear in the profile card. */
  toolbar?: ReactNode;
  onAdminNavigate?: () => void;
}) {
  const queryClient = useQueryClient();
  const { lang } = useUiLang();
  const { theme, setTheme } = useAppTheme();
  const { data: profile } = useProfile();
  const { data: myAccess } = useMyAccess();
  const isPremiumPlan = resolveIsPremium(profile, myAccess);
  const checkAdmin = useServerFn(isAdminUser);
  const { data: adminAccess } = useQuery({
    queryKey: ["admin-access"],
    queryFn: () => checkAdmin(),
    staleTime: 5 * 60 * 1000,
  });
  const isAdmin = adminAccess?.isAdmin === true;
  const push = usePushNotifications();
  const { data: avatarUrl } = useAvatarUrl(profile?.avatar_path);
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetCloseTimer = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 13_000);
  }, []);
  useEffect(() => {
    if (!open) {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      closeTimer.current = null;
      return;
    }
    resetCloseTimer();
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      closeTimer.current = null;
    };
  }, [open, resetCloseTimer]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [whatsAppCode, setWhatsAppCode] = useState<string | null>(null);
  const [whatsAppCodeExpiresAt, setWhatsAppCodeExpiresAt] = useState<string | null>(null);
  const [whatsAppCodeCopied, setWhatsAppCodeCopied] = useState(false);

  const focusInvitation = useQuery({
    queryKey: ["focus-invitation-enabled", profile?.id],
    enabled: !!profile?.id,
    queryFn: () => getFocusInvitationEnabled(profile!.id),
    staleTime: 60_000,
  });
  const updateFocusInvitation = useMutation({
    mutationFn: (enabled: boolean) => setFocusInvitationEnabled(profile!.id, enabled),
    onSuccess: (enabled) => {
      // Switching it on by hand also lifts a "Not now" given in this session.
      if (enabled) allowFocusInvitationAgain();
      queryClient.setQueryData(["focus-invitation-enabled", profile?.id], enabled);
    },
    onError: () => {
      showAppNotification({
        title: translate("Could not update this preference. Please try again.", lang),
        variant: "error",
      });
    },
  });

  const pushPreference = useQuery({
    queryKey: ["push-notifications-enabled", profile?.id],
    enabled: !!profile?.id,
    queryFn: () => getPushNotificationsEnabled(profile!.id),
    staleTime: 60_000,
  });
  const updatePushPreference = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (enabled) {
        const result = await push.enable();
        if (result !== "enabled") throw new Error(result);
      } else {
        await push.disable();
      }
      return setPushNotificationsEnabled(profile!.id, enabled);
    },
    onSuccess: (enabled) => {
      queryClient.setQueryData(["push-notifications-enabled", profile?.id], enabled);
    },
    onError: () => {
      showAppNotification({
        title: translate("Could not update this preference. Please try again.", lang),
        variant: "error",
      });
    },
  });

  const whatsAppStatus = useQuery({
    queryKey: ["whatsapp-study-connection", profile?.id],
    enabled: WHATSAPP_SECTION_VISIBLE && open && !!profile?.id,
    queryFn: () => getWhatsAppStudyConnectionStatus({ data: {} }),
    retry: false,
  });

  const createWhatsAppCode = useMutation({
    mutationFn: () => createWhatsAppStudyLinkCode({ data: {} }),
    onSuccess: (result) => {
      setWhatsAppCode(result.code);
      setWhatsAppCodeExpiresAt(result.expiresAt);
      setWhatsAppCodeCopied(false);
      showAppNotification({
        title: translate("WhatsApp connection", lang),
        variant: "success",
      });
    },
    onError: () => {
      showAppNotification({
        title: translate("Could not generate a connection code. Please try again.", lang),
        variant: "error",
      });
    },
  });

  useEffect(() => {
    if (!open) return;
    setName(profile?.name ?? "");
    setPhone(maskPhone(profile?.phone ?? ""));
    setAvatarFile(null);
    setWhatsAppCode(null);
    setWhatsAppCodeExpiresAt(null);
    setWhatsAppCodeCopied(false);
  }, [open, profile]);

  const avatarPreview = useMemo(() => {
    if (!avatarFile) return null;
    return URL.createObjectURL(avatarFile);
  }, [avatarFile]);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showAppNotification({ title: translate("Choose an image file.", lang), variant: "error" });
      event.target.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      showAppNotification({
        title: translate("Choose a photo up to 5 MB.", lang),
        variant: "error",
      });
      event.target.value = "";
      return;
    }
    setAvatarFile(file);
  }

  const save = useMutation({
    mutationFn: async () => {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      const user = userData.user;
      if (!user) throw new Error("Please sign in again.");

      let avatarPath = profile?.avatar_path ?? null;
      if (avatarFile) {
        const path = `${user.id}/profile-${Date.now()}.${extensionFor(avatarFile)}`;
        const { error: uploadError } = await supabase.storage
          .from(AVATAR_BUCKET)
          .upload(path, avatarFile, {
            cacheControl: "3600",
            contentType: avatarFile.type,
            upsert: true,
          });
        if (uploadError) throw uploadError;
        avatarPath = path;
      }

      const { error } = await supabase
        .from("profiles")
        .update({
          ...(name.trim() ? { name: name.trim() } : {}),
          phone: phone.trim() || null,
          avatar_path: avatarPath,
        })
        .eq("id", user.id);
      if (error) throw error;
      return avatarPath;
    },
    onSuccess: (avatarPath) => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      if (avatarPath) queryClient.invalidateQueries({ queryKey: ["avatar-url", avatarPath] });
      setOpen(false);
      setAvatarFile(null);
      showAppNotification({ title: translate("Profile updated", lang), variant: "success" });
    },
    onError: () =>
      showAppNotification({
        title: translate("Could not save your profile. Please try again.", lang),
        variant: "error",
      }),
  });

  // Nothing made up while the account loads: no "User" name and no plan badge
  // until the real ones are known (test report, 2026-12-11: "User / Free"
  // flashed on every reload, even for Premium accounts).
  const profileKnown = !!profile;
  const displayName = profile ? profile.name || profile.email || "User" : "";
  const photo = avatarPreview ?? avatarUrl ?? undefined;

  // Desktop sidebar and phone menu share one profile card (user request).
  const inCard = presentation !== "icon";
  const isMobileMenu = presentation === "mobile-menu";

  // The button that opens the profile (the card's top row, or an icon).
  const triggerButton = (
    <Button
      variant="ghost"
      size={presentation === "icon" ? "icon" : "default"}
      aria-label={translate("Edit profile", lang)}
      className={cn(
        isMobileMenu
          ? "group h-auto w-full justify-start gap-2 rounded-lg px-1 py-0.5 text-sidebar-foreground hover:bg-sidebar-accent/60"
          : inCard
            ? "group h-auto w-full justify-start gap-3 rounded-lg px-1.5 py-1.5 text-sidebar-foreground hover:bg-sidebar-accent/60"
            : "size-10 rounded-lg p-0 text-sidebar-foreground/70",
        className,
      )}
    >
      <ProfilePhoto
        src={photo}
        alt={displayName}
        className={isMobileMenu ? "size-7" : inCard ? "size-10" : "size-8"}
        fallbackClassName="text-[11px]"
      >
        {profile ? initials(profile.name, profile.email) : <UserRound className="size-4" />}
      </ProfilePhoto>
      {presentation !== "icon" && (
        <>
          <span
            className={cn("min-w-0 flex-1 text-left", isMobileMenu && "flex items-center gap-1.5")}
          >
            <span
              className={cn(
                "block truncate font-semibold text-sidebar-foreground",
                inCard ? "text-sm" : "text-xs",
              )}
            >
              <span data-testid="profile-name">{displayName.split(/\s+/)[0]}</span>
            </span>
            {inCard && profileKnown && (
              <span
                data-testid="profile-plan"
                data-plan={isAdmin ? "admin" : isPremiumPlan ? "premium" : "free"}
                className={cn(
                  "inline-flex shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none",
                  isMobileMenu ? "mt-0" : "mt-1",
                  isAdmin
                    ? "bg-primary text-primary-foreground"
                    : isPremiumPlan
                      ? "bg-warning text-warning-foreground"
                      : "bg-sidebar-accent text-sidebar-foreground/70",
                )}
              >
                {isAdmin ? "Admin" : isPremiumPlan ? "Premium" : "Free"}
              </span>
            )}
          </span>
          <ArrowRight
            className={cn(
              "shrink-0 text-sidebar-foreground/60 transition-colors group-hover:translate-x-0.5 group-hover:text-sidebar-foreground",
              "size-4",
            )}
            strokeWidth={2.25}
            aria-hidden="true"
          />
        </>
      )}
    </Button>
  );

  // The form itself, shared by the desktop popover and the phone dialog.
  const form = (
    <>
      <div className="space-y-5">
        <div className="flex items-center gap-4">
          <ProfilePhoto
            src={photo}
            alt={displayName}
            className="size-16"
            fallbackClassName="text-base"
          >
            {initials(name || profile?.name, profile?.email)}
          </ProfilePhoto>
          <div className="relative min-w-0 space-y-2">
            <Button asChild variant="outline" size="sm">
              <Label htmlFor="profile-photo" className="cursor-pointer">
                <Camera className="size-4" />
                {translate("Choose photo", lang)}
              </Label>
            </Button>
            <Input
              id="profile-photo"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarChange}
            />
            {avatarFile && (
              <p className="truncate text-xs text-muted-foreground">{avatarFile.name}</p>
            )}
          </div>
        </div>

        <section className="space-y-2 rounded-xl bg-background/40 p-3">
          <Label htmlFor="app-theme">{lang === "pt" ? "Tema do aplicativo" : "App theme"}</Label>
          <select
            id="app-theme"
            value={theme}
            onChange={(event) => {
              void setTheme(event.target.value as "classic" | "google-dark").catch(() => {
                showAppNotification({
                  title:
                    lang === "pt"
                      ? "O tema foi aplicado, mas não foi salvo na sua conta. Tente novamente."
                      : "The theme was applied, but could not be saved to your account. Try again.",
                  variant: "error",
                });
              });
            }}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="classic">Tema Dark</option>
            <option value="google-dark">Tema Soft</option>
          </select>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {lang === "pt"
              ? "A preferência é salva na sua conta e vale em qualquer aparelho ao entrar."
              : "Your preference is saved to your account and applies on any device when you sign in."}
          </p>
        </section>

        <div className="space-y-2">
          <Label htmlFor="profile-name">{translate("Name", lang)}</Label>
          <Input
            id="profile-name"
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="profile-phone">{translate("Phone", lang)}</Label>
          <Input
            id="profile-phone"
            type="tel"
            value={phone}
            placeholder="(99) 99999-9999"
            maxLength={15}
            onChange={(event) => setPhone(maskPhone(event.target.value))}
          />
        </div>
      </div>

      {WHATSAPP_SECTION_VISIBLE ? (
        <section className="space-y-3 rounded-xl border border-border bg-background/40 p-3">
          <div className="flex items-start gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#25D366]/10 text-[#25D366]">
              <MessageCircle className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <h3 className="text-sm font-semibold">{translate("Study by WhatsApp", lang)}</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {translate(
                  "Connect your account to prepare for English practice with EVO on WhatsApp.",
                  lang,
                )}
              </p>
            </div>
          </div>

          {whatsAppStatus.isLoading ? (
            <p className="text-xs text-muted-foreground">{translate("Loading", lang)}</p>
          ) : whatsAppStatus.data?.connectedPhone ? (
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-sm font-medium text-brand-green">
                <Check className="size-4" aria-hidden="true" />
                {translate("Your WhatsApp is connected.", lang)}
              </p>
              <p className="text-xs text-muted-foreground">
                {translate("Connected number", lang)}: {whatsAppStatus.data.connectedPhone}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {translate(
                  "WhatsApp account linking is prepared, but English practice through WhatsApp is not active yet.",
                  lang,
                )}
              </p>
            </div>
          ) : whatsAppStatus.data?.ready ? (
            <div className="space-y-3">
              {whatsAppStatus.data.businessPhoneNumber ? (
                <p className="text-xs text-muted-foreground">
                  {translate("Send this code to the official Evoluir+ WhatsApp number:", lang)}{" "}
                  <span className="font-semibold text-foreground">
                    {whatsAppStatus.data.businessPhoneNumber}
                  </span>
                </p>
              ) : null}
              {whatsAppCode ? (
                <div className="space-y-2 rounded-lg bg-muted/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-2xl font-bold tracking-[0.2em]">{whatsAppCode}</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(whatsAppCode);
                          setWhatsAppCodeCopied(true);
                          showAppNotification({
                            title: translate("Code copied.", lang),
                            variant: "success",
                          });
                        } catch {
                          showAppNotification({
                            title: translate("The text could not be copied.", lang),
                            variant: "error",
                          });
                        }
                      }}
                    >
                      {whatsAppCodeCopied ? (
                        <Check className="size-4" aria-hidden="true" />
                      ) : (
                        <Copy className="size-4" aria-hidden="true" />
                      )}
                      {translate("Copy code", lang)}
                    </Button>
                  </div>
                  {whatsAppCodeExpiresAt ? (
                    <p className="text-xs text-muted-foreground">
                      {translate("Code expires at", lang)}{" "}
                      {new Date(whatsAppCodeExpiresAt).toLocaleTimeString(
                        lang === "pt" ? "pt-BR" : "en-US",
                        { hour: "2-digit", minute: "2-digit" },
                      )}
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    {lang === "pt"
                      ? "No WhatsApp, envie: CONECTAR " + whatsAppCode
                      : "In WhatsApp, send: CONNECT " + whatsAppCode}
                  </p>
                </div>
              ) : null}
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={createWhatsAppCode.isPending}
                onClick={() => createWhatsAppCode.mutate()}
              >
                {createWhatsAppCode.isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <MessageCircle className="size-4" aria-hidden="true" />
                )}
                {translate(
                  createWhatsAppCode.isPending ? "Generating…" : "Generate connection code",
                  lang,
                )}
              </Button>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {translate(
                "The WhatsApp connection is not available yet. The official Meta setup is still being completed.",
                lang,
              )}
            </p>
          )}
        </section>
      ) : null}

      <section className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background/40 p-3">
        <div className="min-w-0 space-y-1">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Bell className="size-4" aria-hidden="true" />
            {translate("Push notifications", lang)}
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {translate(
              "Allow Evoluir+ to send reminders and learning updates to this device.",
              lang,
            )}
          </p>
        </div>
        <Switch
          checked={pushPreference.data ?? true}
          disabled={!profile?.id || pushPreference.isLoading || updatePushPreference.isPending}
          onCheckedChange={(enabled) => updatePushPreference.mutate(enabled)}
          aria-label={translate("Push notifications", lang)}
        />
      </section>

      <section className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background/40 p-3">
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-semibold">{translate("EVO Focus suggestions", lang)}</h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {translate(
              "Allow EVO to suggest starting a Focus session when you begin studying.",
              lang,
            )}
          </p>
        </div>
        <Switch
          checked={focusInvitation.data ?? true}
          disabled={!profile?.id || focusInvitation.isLoading || updateFocusInvitation.isPending}
          onCheckedChange={(enabled) => updateFocusInvitation.mutate(enabled)}
          aria-label={translate("EVO Focus suggestions", lang)}
        />
      </section>

      <div className="flex flex-row items-center justify-between gap-2">
        <AdminPanelButton
          showLabel
          className="mr-auto"
          onNavigate={() => {
            setOpen(false);
            if (presentation === "mobile-menu") onAdminNavigate?.();
          }}
        />
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending && <Loader2 className="size-4 animate-spin" />}
          {save.isPending ? translate("Saving...", lang) : translate("Save profile", lang)}
        </Button>
      </div>
    </>
  );

  // The photo/name row is the only profile entry point; language is the only
  // control in the lower row.
  const profileCard = (trigger: ReactNode) => (
    <div
      className={cn(
        "rounded-xl border border-sidebar-border/70 bg-sidebar-accent/45 shadow-sm",
        isMobileMenu ? "mt-1.5 px-2 py-1" : "p-2",
      )}
    >
      {trigger}
      <div
        className={cn(
          "border-t border-sidebar-border/60",
          isMobileMenu ? "mt-1 pt-1" : "mt-1.5 pt-1.5",
        )}
      >
        {toolbar}
      </div>
    </div>
  );

  // Desktop sidebar (user request): opens right above its button, like a menu
  // from the sidebar's footer, not centred on the screen.
  if (presentation === "dashboard-sidebar") {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        {profileCard(<PopoverTrigger asChild>{triggerButton}</PopoverTrigger>)}
        <PopoverContent
          collisionPadding={16}
          sticky="always"
          side="top"
          align="start"
          sideOffset={8}
          onPointerMove={resetCloseTimer}
          onKeyDown={resetCloseTimer}
          onClick={resetCloseTimer}
          // The gear toggles the popover itself; its click is not "outside".
          className={cn(
            "dashboard-shell dark max-h-[min(calc(100dvh-2rem),var(--radix-popover-content-available-height))] w-[min(21rem,calc(100vw-2rem))] space-y-4 overflow-x-hidden overflow-y-auto p-5",
            graphitePanelClass,
          )}
        >
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold leading-none">
              {translate("Profile", lang)}
            </h2>
            <p className="text-sm text-muted-foreground">
              {translate("Update your photo and personal details.", lang)}
            </p>
          </div>
          {form}
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {presentation === "mobile-menu" ? (
        profileCard(<DialogTrigger asChild>{triggerButton}</DialogTrigger>)
      ) : (
        <DialogTrigger asChild>{triggerButton}</DialogTrigger>
      )}
      <DialogContent
        onPointerMove={resetCloseTimer}
        onKeyDown={resetCloseTimer}
        onClick={resetCloseTimer}
        // Translucent graphite like Weather talk and the bell (user request).
        // Phones: inset from the edges with rounded corners and never taller than
        // the screen; a darker dim there, since the side menu stays open behind.
        overlayClassName="bg-black/60 lg:bg-black/30"
        className={cn(
          "dashboard-shell dark max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl",
          graphitePanelClass,
        )}
      >
        <DialogHeader>
          <DialogTitle>{translate("Profile", lang)}</DialogTitle>
          <DialogDescription>
            {translate("Update your photo and personal details.", lang)}
          </DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}
