import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

const FOCUS_INVITATION_KEY = "evo_focus_invitation_enabled";
const PUSH_NOTIFICATIONS_KEY = "push_notifications_enabled";

function asPreferences(value: Json | null | undefined): Record<string, Json | undefined> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, Json | undefined>)
    : {};
}

/** Defaults to enabled so existing students keep the current EVO experience. */
export async function getFocusInvitationEnabled(userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("learning_profile")
    .select("learning_preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return asPreferences(data?.learning_preferences)[FOCUS_INVITATION_KEY] !== false;
}

/** Persist this UI preference without overwriting the student's other learning preferences. */
export async function setFocusInvitationEnabled(
  userId: string,
  enabled: boolean,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("learning_profile")
    .select("learning_preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;

  const learningPreferences = {
    ...asPreferences(data?.learning_preferences),
    [FOCUS_INVITATION_KEY]: enabled,
  };

  const result = data
    ? await supabase
        .from("learning_profile")
        .update({ learning_preferences: learningPreferences })
        .eq("user_id", userId)
    : await supabase
        .from("learning_profile")
        .insert({ user_id: userId, learning_preferences: learningPreferences });

  if (result.error) throw result.error;
  return enabled;
}

/** Defaults to enabled to preserve the existing push experience for current students. */
export async function getPushNotificationsEnabled(userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("learning_profile")
    .select("learning_preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return asPreferences(data?.learning_preferences)[PUSH_NOTIFICATIONS_KEY] !== false;
}

/** Saves the student's push preference without changing other learning preferences. */
export async function setPushNotificationsEnabled(
  userId: string,
  enabled: boolean,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("learning_profile")
    .select("learning_preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;

  const learningPreferences = {
    ...asPreferences(data?.learning_preferences),
    [PUSH_NOTIFICATIONS_KEY]: enabled,
  };
  const result = data
    ? await supabase
        .from("learning_profile")
        .update({ learning_preferences: learningPreferences })
        .eq("user_id", userId)
    : await supabase
        .from("learning_profile")
        .insert({ user_id: userId, learning_preferences: learningPreferences });
  if (result.error) throw result.error;
  return enabled;
}

const REACTIVATION_EMAIL_KEY = "reactivation_email_opt_in";

/** Marketing reactivation is opt-in: existing students remain unsubscribed by default. */
export async function getReactivationEmailEnabled(userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("learning_profile")
    .select("learning_preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return asPreferences(data?.learning_preferences)[REACTIVATION_EMAIL_KEY] === true;
}

/** Save explicit consent without overwriting other learning preferences. */
export async function setReactivationEmailEnabled(
  userId: string,
  enabled: boolean,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("learning_profile")
    .select("learning_preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  const learningPreferences = {
    ...asPreferences(data?.learning_preferences),
    [REACTIVATION_EMAIL_KEY]: enabled,
  };
  const result = data
    ? await supabase
        .from("learning_profile")
        .update({ learning_preferences: learningPreferences })
        .eq("user_id", userId)
    : await supabase
        .from("learning_profile")
        .insert({ user_id: userId, learning_preferences: learningPreferences });
  if (result.error) throw result.error;
  return enabled;
}

const APP_THEME_KEY = "app_theme";

/** The theme saved in the student's account, or null when none was chosen yet. */
export async function getAppThemePreference(
  userId: string,
): Promise<"classic" | "google-dark" | null> {
  const { data, error } = await supabase
    .from("learning_profile")
    .select("learning_preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  const saved = asPreferences(data?.learning_preferences)[APP_THEME_KEY];
  return saved === "classic" || saved === "google-dark" ? saved : null;
}

/** Saves the theme to the account without changing other learning preferences. */
export async function setAppThemePreference(
  userId: string,
  theme: "classic" | "google-dark",
): Promise<void> {
  const { data, error } = await supabase
    .from("learning_profile")
    .select("learning_preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  const learningPreferences = {
    ...asPreferences(data?.learning_preferences),
    [APP_THEME_KEY]: theme,
  };
  const result = data
    ? await supabase
        .from("learning_profile")
        .update({ learning_preferences: learningPreferences })
        .eq("user_id", userId)
    : await supabase
        .from("learning_profile")
        .insert({ user_id: userId, learning_preferences: learningPreferences });
  if (result.error) throw result.error;
}
