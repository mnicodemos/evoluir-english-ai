import { Link } from "@tanstack/react-router";
import { BriefcaseBusiness, Crown, Download, FileText, HeartHandshake } from "lucide-react";
import { useState } from "react";

import { LifeSectionTitle, useLifeT } from "@/components/life/LifeNav";
import { useLife } from "@/hooks/useLife";
import { useProfile } from "@/hooks/useProfile";
import {
  BUSINESS_MATERIAL,
  WELLBEING_LEVELS,
  WELLBEING_MATERIALS,
  normalizeWellbeingLevel,
  wellbeingMaterialUrl,
  type WellbeingMaterial,
} from "@/lib/wellbeingMaterials";
import { cn } from "@/lib/utils";

/**
 * Wellbeing in English (2026-12-16): two bilingual PDFs per CEFR level, the
 * student's own level first, wellbeing used as a study tool (vocabulary,
 * phrases to repeat with EVO and a short quiz in each PDF). Downloads follow
 * the Life+ Premium model, like routine, habits and meditations; the
 * Business interview guide sits with them as its own download.
 */
export function WellbeingMaterials() {
  const { t, lang } = useLifeT();
  const { data: profile } = useProfile();
  const { data: life } = useLife();
  const premium = !!life?.premium;
  const ownLevel = normalizeWellbeingLevel(profile?.level);
  const [showAll, setShowAll] = useState(false);

  const own = WELLBEING_MATERIALS.filter((material) => material.level === ownLevel);
  const others = WELLBEING_MATERIALS.filter((material) => material.level !== ownLevel);

  return (
    <section
      id="bem-estar"
      className="card-soft min-w-0 scroll-mt-4 p-3 sm:p-4"
      aria-labelledby="wellbeing-title"
    >
      <LifeSectionTitle
        id="wellbeing-title"
        icon={HeartHandshake}
        accent="rose"
        title={t("Wellbeing in English")}
        subtitle={t(
          "Two bilingual PDFs at your level: read, learn the vocabulary, repeat the phrases with EVO and answer the quiz.",
        )}
        meta={ownLevel}
      />
      <ul className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {own.map((material) => (
          <MaterialCard key={material.id} material={material} premium={premium} lang={lang} />
        ))}
        <MaterialCard material={BUSINESS_MATERIAL} premium={premium} lang={lang} business />
      </ul>
      <button
        type="button"
        aria-expanded={showAll}
        onClick={() => setShowAll((open) => !open)}
        className="mt-3 inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-semibold text-brand-green transition-colors hover:bg-brand-green/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/60"
      >
        {showAll ? t("Show only my level") : t("See materials from every level")}
      </button>
      {showAll ? (
        <div className="mt-2 grid min-w-0 gap-4">
          {WELLBEING_LEVELS.filter((level) => level !== ownLevel).map((level) => (
            <div key={level} className="min-w-0">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                {level}
              </h3>
              <ul className="mt-2 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {others
                  .filter((material) => material.level === level)
                  .map((material) => (
                    <MaterialCard
                      key={material.id}
                      material={material}
                      premium={premium}
                      lang={lang}
                    />
                  ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function MaterialCard({
  material,
  premium,
  lang,
  business = false,
}: {
  material: WellbeingMaterial;
  premium: boolean;
  lang: string;
  business?: boolean;
}) {
  const { t } = useLifeT();
  const title = lang === "pt" ? material.titlePt : material.titleEn;
  const otherTitle = lang === "pt" ? material.titleEn : material.titlePt;
  const Icon = business ? BriefcaseBusiness : FileText;
  return (
    <li className="min-w-0">
      <article
        className={cn(
          "flex h-full min-w-0 flex-col gap-2 rounded-xl bg-secondary/50 p-3",
          business && "ring-1 ring-brand-green/40",
        )}
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-green/15 text-brand-green">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-sm font-semibold leading-snug">{title}</h3>
            <p className="mt-0.5 break-words text-xs leading-snug text-muted-foreground">
              {otherTitle}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-border bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
            {material.level}
          </span>
        </div>
        <p className="break-words text-xs leading-snug text-muted-foreground">
          {business
            ? t("Phrases and confidence for interviews and work communication.")
            : t("Bilingual PDF with vocabulary, phrases and a short quiz.")}
        </p>
        <div className="mt-auto pt-1">
          {premium ? (
            <a
              href={wellbeingMaterialUrl(material)}
              download={material.file}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-brand-green/15 px-3 text-xs font-semibold text-brand-green transition-colors hover:bg-brand-green/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/60"
            >
              <Download className="size-3.5 shrink-0" aria-hidden="true" />
              {t("Download PDF")}
            </a>
          ) : (
            <Link
              to="/premium"
              aria-label={`${title} · Premium`}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-secondary/70 px-3 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/60"
            >
              <Crown className="size-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              {t("Download with Premium")}
            </Link>
          )}
        </div>
      </article>
    </li>
  );
}
