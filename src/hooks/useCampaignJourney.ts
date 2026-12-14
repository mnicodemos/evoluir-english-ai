import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { fillJourney, journeyMessage } from "@/lib/campaignJourney";
import { loadCampaignJourney } from "@/lib/campaignJourney.functions";
import { fillTrial, trialMessage } from "@/lib/trialJourney";
import { useUiLang } from "@/lib/uiLang";

/**
 * The signed-in student's journey of the day, shared by every caller: the
 * launch campaign's Premium days or the first subscription's free trial.
 * `chip` is the header label and `fill` completes a translated text.
 */
export function useCampaignJourney() {
  const load = useServerFn(loadCampaignJourney);
  const { lang } = useUiLang();
  const { data } = useQuery({
    queryKey: ["campaign-journey"],
    queryFn: () => load(),
    staleTime: 10 * 60 * 1000,
  });
  if (!data) return null;
  if (data.kind === "trial") {
    return {
      kind: data.kind,
      day: data.day,
      /** Still inside the free days (false on the recovery day). */
      running: data.day <= data.total,
      chip: data.day <= data.total ? "Premium trial · day {day} of {total}" : "Premium trial ended",
      message: trialMessage(data),
      fill: (text: string) => fillTrial(text, data, lang),
    };
  }
  const message = journeyMessage(data.day, data.conversations);
  if (!message) return null;
  return {
    kind: data.kind,
    day: data.day,
    running: data.day <= 10,
    chip: data.day <= 10 ? "Premium · day {day} of 10" : message.title,
    message,
    fill: (text: string) =>
      fillJourney(text, data.conversations).replace("{day}", String(data.day)),
  };
}
