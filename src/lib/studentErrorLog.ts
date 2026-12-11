// Browser side of the student error log (see studentErrors.ts): sends a
// failure in the background, never throws and never delays the screen.

import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  cleanStudentError,
  createReportThrottle,
  type StudentErrorInput,
} from "@/lib/studentErrors";
import { reportStudentError as sendStudentError } from "@/lib/studentErrors.functions";

const allow = createReportThrottle();

/** Records one failure the student saw. Signed-out screens record nothing. */
export function reportStudentError(input: StudentErrorInput) {
  try {
    if (typeof window === "undefined") return;
    const record = cleanStudentError(input, window.location.pathname);
    if (record.cause === "—") return;
    const key = [record.area, record.screen, record.action, record.cause].join("|");
    if (!allow(key, Date.now())) return;
    void supabase.auth
      .getSession()
      .then(({ data }) => (data.session ? sendStudentError({ data: record }) : null))
      .catch(() => undefined);
  } catch {
    // Recording must never break the screen.
  }
}

function toastText(message: unknown): string {
  return typeof message === "string" ? message : "";
}

let installed = false;

/**
 * Every error notice the student sees is recorded with its screen, so a
 * failure whose code has no explicit report still reaches the owner.
 */
export function installErrorToastLog() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = toast.error.bind(toast);
  toast.error = ((message, options) => {
    const description = toastText((options as { description?: unknown } | undefined)?.description);
    const text = [toastText(message), description].filter(Boolean).join(" · ");
    if (text) reportStudentError({ action: "Aviso de erro na tela", cause: text });
    return original(message, options);
  }) as typeof toast.error;
}
