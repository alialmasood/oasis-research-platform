import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ENTITIES } from "../entities";
import {
  assembleEntitiesReport,
  countResearchers,
  countUnits,
  type EntitiesReportSourceUser,
} from "./entitiesReportModel";

function user(partial: Partial<EntitiesReportSourceUser> & Pick<EntitiesReportSourceUser, "fullNameAr">): EntitiesReportSourceUser {
  return {
    fullNameEn: null,
    academicTitle: null,
    entity: null,
    department: null,
    isActive: true,
    ...partial,
  };
}

describe("entities report assembly", () => {
  it("keeps the full catalog and places researchers on matching units", () => {
    const report = assembleEntitiesReport(
      [
        user({
          fullNameAr: "أحمد علي",
          academicTitle: "أستاذ",
          entity: "كلية الهندسة",
          department: "الهندسة المدنية",
        }),
        user({
          fullNameAr: "سارة كريم",
          entity: "  كلية الهندسة ",
          department: "قسم غير موجود",
          isActive: false,
        }),
        user({
          fullNameAr: "ليث جاسم",
          academicTitle: "مدرس",
          entity: "كلية الطب",
          department: "فرع الجراحة",
        }),
        user({
          fullNameAr: "هدى سالم",
          entity: "تشكيل خارجي",
          department: "وحدة المتابعة",
        }),
        user({
          fullNameAr: null,
          fullNameEn: "No Entity",
          entity: null,
          department: null,
        }),
      ],
      new Date("2026-12-12T09:00:00.000Z")
    );

    assert.equal(report.generatedAt, "2026-12-12T09:00:00.000Z");
    assert.equal(report.groups.filter((group) => group.kind !== "external").length, ENTITIES.length);
    assert.equal(report.totals.researchers, 5);
    assert.equal(report.totals.activeResearchers, 4);

    const engineering = report.groups.find((group) => group.name === "كلية الهندسة");
    assert.ok(engineering);
    const civil = engineering.units.find((unit) => unit.name === "الهندسة المدنية");
    assert.equal(civil?.kind, "department");
    assert.deepEqual(civil?.researchers.map((person) => person.name), ["أحمد علي"]);
    const unmatched = engineering.units.find((unit) => unit.name === "قسم غير موجود");
    assert.equal(unmatched?.kind, "unclassified");
    assert.equal(unmatched?.researchers[0]?.isActive, false);
    assert.equal(countUnits(engineering, "department") > 0, true);
    assert.equal(countResearchers(engineering), 2);

    const medicine = report.groups.find((group) => group.name === "كلية الطب");
    const surgery = medicine?.units.find((unit) => unit.name === "فرع الجراحة");
    assert.equal(surgery?.kind, "branch");
    assert.equal(surgery?.researchers[0]?.academicTitle, "مدرس");

    const outside = report.groups.find((group) => group.name === "تشكيل خارجي");
    assert.equal(outside?.kind, "external");
    assert.equal(outside?.units[0]?.name, "وحدة المتابعة");

    const missing = report.groups.find((group) => group.name === "غير محدد");
    assert.equal(missing?.units[0]?.researchers[0]?.name, "No Entity");
    assert.equal(report.roster.length, 5);
    const ahmed = report.roster.find((row) => row.name === "أحمد علي");
    assert.equal(ahmed?.entity, "كلية الهندسة");
    assert.equal(ahmed?.unit, "الهندسة المدنية");
    assert.equal(ahmed?.unitKind, "department");
    const laith = report.roster.find((row) => row.name === "ليث جاسم");
    assert.equal(laith?.unitKind, "branch");
  });

  it("exports an empty roster while keeping every formation", () => {
    const report = assembleEntitiesReport([]);
    assert.equal(report.roster.length, 0);
    assert.equal(report.totals.researchers, 0);
    assert.equal(report.groups.length, ENTITIES.length);
    const palm = report.groups.find((group) => group.name === "مركز ابحاث النخيل");
    assert.equal(palm?.units.length, 0);
  });
});
