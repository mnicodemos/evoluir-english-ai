/**
 * Wellbeing study materials in Life+ AI (2026-12-16): two bilingual PDFs per
 * CEFR level, wellbeing used as an English study tool (vocabulary, phrases to
 * repeat with EVO and a short quiz inside each PDF). The Business interview
 * guide PDF is offered on the Business English page. The PDFs are stored base64-encoded in
 * src/assets/materiais-bem-estar (the GitHub connector only pushes UTF-8)
 * and emitted as real PDF assets at build time, like the tutorial shorts.
 * URLs: /materiais-bem-estar/<file>.pdf
 */
export type WellbeingLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export type WellbeingMaterial = {
  id: string;
  level: WellbeingLevel | "Business";
  titlePt: string;
  titleEn: string;
  file: string;
};

export const WELLBEING_LEVELS: readonly WellbeingLevel[] = [
  "A1",
  "A2",
  "B1",
  "B2",
  "C1",
  "C2",
] as const;

export const WELLBEING_MATERIALS: readonly WellbeingMaterial[] = [
  {
    id: "a1-rotina-saudavel",
    level: "A1",
    titlePt: "Rotina Saudável",
    titleEn: "A Healthy Routine",
    file: "a1-rotina-saudavel.pdf",
  },
  {
    id: "a1-gratidao",
    level: "A1",
    titlePt: "Gratidão Todos os Dias",
    titleEn: "Gratitude Every Day",
    file: "a1-gratidao.pdf",
  },
  {
    id: "a2-dormir-bem",
    level: "A2",
    titlePt: "Dormir Bem",
    titleEn: "Sleeping Well",
    file: "a2-dormir-bem.pdf",
  },
  {
    id: "a2-mover-o-corpo",
    level: "A2",
    titlePt: "Mover o Corpo",
    titleEn: "Moving Your Body",
    file: "a2-mover-o-corpo.pdf",
  },
  {
    id: "b1-espiritualidade-autoestima",
    level: "B1",
    titlePt: "Espiritualidade e Autoestima",
    titleEn: "Spirituality and Self-Esteem",
    file: "b1-espiritualidade-autoestima.pdf",
  },
  {
    id: "b1-equilibrio-trabalho-vida",
    level: "B1",
    titlePt: "Equilíbrio Trabalho–Vida",
    titleEn: "Work–Life Balance",
    file: "b1-equilibrio-trabalho-vida.pdf",
  },
  {
    id: "b2-ciencia-do-sucesso",
    level: "B2",
    titlePt: "A Ciência do Sucesso",
    titleEn: "The Science of Success",
    file: "b2-ciencia-do-sucesso.pdf",
  },
  {
    id: "b2-acao-sustentavel",
    level: "B2",
    titlePt: "Ação Sustentável",
    titleEn: "Sustainable Action",
    file: "b2-acao-sustentavel.pdf",
  },
  {
    id: "c1-sabedoria-dos-ciclos",
    level: "C1",
    titlePt: "A Sabedoria dos Ciclos",
    titleEn: "The Wisdom of Cycles",
    file: "c1-sabedoria-dos-ciclos.pdf",
  },
  {
    id: "c1-resiliencia",
    level: "C1",
    titlePt: "Resiliência",
    titleEn: "Resilience",
    file: "c1-resiliencia.pdf",
  },
  {
    id: "c2-proposito-e-legado",
    level: "C2",
    titlePt: "Propósito e Legado",
    titleEn: "Purpose and Legacy",
    file: "c2-proposito-e-legado.pdf",
  },
  {
    id: "c2-atencao-e-presenca",
    level: "C2",
    titlePt: "Atenção e Presença",
    titleEn: "Attention and Presence",
    file: "c2-atencao-e-presenca.pdf",
  },
] as const;

/** Business download (Business English page): practical English for interviews and work. */
export const BUSINESS_MATERIAL: WellbeingMaterial = {
  id: "business-guia-entrevistas",
  level: "Business",
  titlePt: "Guia Prático de Inglês para Entrevistas",
  titleEn: "Practical English Guide for Interviews",
  file: "business-guia-entrevistas.pdf",
};

export function wellbeingMaterialUrl(material: WellbeingMaterial): string {
  return `/materiais-bem-estar/${material.file}`;
}

/** The student's own level first; unknown levels fall back to A1. */
export function normalizeWellbeingLevel(level: string | null | undefined): WellbeingLevel {
  const upper = (level ?? "").trim().toUpperCase();
  return (WELLBEING_LEVELS as readonly string[]).includes(upper) ? (upper as WellbeingLevel) : "A1";
}

export function wellbeingMaterialsForLevel(
  level: string | null | undefined,
): readonly WellbeingMaterial[] {
  const own = normalizeWellbeingLevel(level);
  return WELLBEING_MATERIALS.filter((material) => material.level === own);
}
