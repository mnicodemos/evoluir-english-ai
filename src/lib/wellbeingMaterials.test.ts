import { describe, expect, it } from "vitest";

import {
  BUSINESS_MATERIAL,
  WELLBEING_LEVELS,
  WELLBEING_MATERIALS,
  normalizeWellbeingLevel,
  wellbeingMaterialUrl,
  wellbeingMaterialsForLevel,
} from "./wellbeingMaterials";

describe("wellbeing materials", () => {
  it("has exactly two PDFs per CEFR level, plus the Business guide", () => {
    for (const level of WELLBEING_LEVELS) {
      expect(WELLBEING_MATERIALS.filter((material) => material.level === level)).toHaveLength(2);
    }
    expect(BUSINESS_MATERIAL.level).toBe("Business");
    expect(BUSINESS_MATERIAL.file.endsWith(".pdf")).toBe(true);
  });

  it("has unique ids and files, all served from the materials folder", () => {
    const all = [...WELLBEING_MATERIALS, BUSINESS_MATERIAL];
    expect(new Set(all.map((material) => material.id)).size).toBe(all.length);
    expect(new Set(all.map((material) => material.file)).size).toBe(all.length);
    for (const material of all) {
      expect(wellbeingMaterialUrl(material)).toBe(`/materiais-bem-estar/${material.file}`);
      expect(material.titlePt.length).toBeGreaterThan(0);
      expect(material.titleEn.length).toBeGreaterThan(0);
    }
  });

  it("puts the student's own level first and falls back to A1", () => {
    expect(wellbeingMaterialsForLevel("b2").map((material) => material.level)).toEqual([
      "B2",
      "B2",
    ]);
    expect(normalizeWellbeingLevel("c1")).toBe("C1");
    expect(normalizeWellbeingLevel(null)).toBe("A1");
    expect(normalizeWellbeingLevel("unknown")).toBe("A1");
  });
});
