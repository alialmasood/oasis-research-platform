import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FacultyMember } from "./facultyTypes";
import {
  applyFacultyMemoryFilters,
  facultyMemberMatchesSearch,
  presentDegreeTypes,
} from "./facultySearch";

function member(partial: Partial<FacultyMember>): FacultyMember {
  return {
    id: "1",
    fullNameAr: "أحمد علي",
    fullNameEn: "Ahmed Ali",
    displayName: "أحمد علي",
    email: "ahmed@uobasrah.edu.iq",
    phone: "07700000000",
    academicTitle: "أستاذ",
    entity: "كلية الهندسة",
    department: "الهندسة المدنية",
    generalSpecialization: "إنشاءات",
    specificSpecialization: "خرسانة",
    employeeNumber: "E-440",
    appointmentYear: 2014,
    gender: "ذكر",
    avatarUrl: null,
    highestDegree: "دكتوراه",
    highestDegreeType: "PHD",
    degreesCount: 3,
    profileCompletePercent: 100,
    isActive: true,
    privateNoticeCount: 0,
    ...partial,
  };
}

describe("faculty degree filter options", () => {
  it("keeps only certificates that exist, in the official order", () => {
    assert.deepEqual(presentDegreeTypes(["PHD", "BACHELORS", null, "PHD", "BOARD"]), [
      "BACHELORS",
      "PHD",
      "BOARD",
    ]);
    assert.deepEqual(presentDegreeTypes([null, undefined]), []);
  });
});

describe("faculty table search", () => {
  const row = member({});

  it("matches every visible column, not only the name", () => {
    assert.equal(facultyMemberMatchesSearch(row, "أحمد"), true);
    assert.equal(facultyMemberMatchesSearch(row, "Ahmed"), true);
    assert.equal(facultyMemberMatchesSearch(row, "uobasrah"), true);
    assert.equal(facultyMemberMatchesSearch(row, "أستاذ"), true);
    assert.equal(facultyMemberMatchesSearch(row, "الهندسة المدنية"), true);
    assert.equal(facultyMemberMatchesSearch(row, "خرسانة"), true);
    assert.equal(facultyMemberMatchesSearch(row, "دكتوراه"), true);
    assert.equal(facultyMemberMatchesSearch(row, "2014"), true);
    assert.equal(facultyMemberMatchesSearch(row, "ذكر"), true);
    assert.equal(facultyMemberMatchesSearch(row, "مكتمل"), true);
    assert.equal(facultyMemberMatchesSearch(row, "E-440"), true);
  });

  it("matches an incomplete profile by its status text", () => {
    const incomplete = member({ profileCompletePercent: 67, highestDegree: "ماجستير", highestDegreeType: "MASTERS" });
    assert.equal(facultyMemberMatchesSearch(incomplete, "غير مكتمل"), true);
    assert.equal(facultyMemberMatchesSearch(incomplete, "67"), true);
    assert.equal(facultyMemberMatchesSearch(incomplete, "مكتمل"), false);
  });

  it("ignores an empty query and applies completion together with search", () => {
    const rows = [
      row,
      member({ id: "2", displayName: "سارة", fullNameAr: "سارة", profileCompletePercent: 33, email: "sara@uobasrah.edu.iq" }),
    ];
    assert.equal(facultyMemberMatchesSearch(row, "   "), true);
    assert.deepEqual(
      applyFacultyMemoryFilters(rows, { search: "سارة", completion: "incomplete" }).map((item) => item.id),
      ["2"]
    );
    assert.deepEqual(
      applyFacultyMemoryFilters(rows, { search: "uobasrah", completion: "complete" }).map((item) => item.id),
      ["1"]
    );
  });
});
