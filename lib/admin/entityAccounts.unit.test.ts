import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ENTITIES, isCenterEntity, isCollegeEntity } from "@/lib/entities";
import {
  createdAccountsExcelRows,
  formationUsernameBase,
  generateEasyPassword,
  isValidUsername,
  kindForEntityCatalog,
  suggestUsername,
} from "./entityAccountsShared";

describe("entity account helpers", () => {
  it("maps colleges to dean accounts and centers to director accounts", () => {
    assert.equal(kindForEntityCatalog("college"), "DEAN");
    assert.equal(kindForEntityCatalog("center"), "CENTER_DIRECTOR");
  });

  it("generates easy 8-character passwords", () => {
    const password = generateEasyPassword(8);
    assert.equal(password.length, 8);
    assert.match(password, /^[a-z]{4}[2-9]{4}$/);
  });

  it("accepts latin usernames and shortens the English formation name", () => {
    assert.equal(isValidUsername("science"), true);
    assert.equal(isValidUsername("عميد"), false);
    assert.equal(formationUsernameBase("كلية العلوم"), "science");
    assert.equal(formationUsernameBase("كلية علوم الحاسوب وتكنولوجيا المعلومات"), "csit");
    assert.equal(formationUsernameBase("مركز ابحاث النخيل"), "datepalm");
    assert.equal(suggestUsername("كلية العلوم"), "science");
    assert.equal(suggestUsername("كلية العلوم", ["science"]), "science2");
    assert.equal(suggestUsername("كلية الهندسة", ["engineer"]), "enginee2");

    const formations = ENTITIES.filter(
      (name) => isCollegeEntity(name) || isCenterEntity(name) || name === "المكتبة المركزية"
    );
    const bases = formations.map(formationUsernameBase);
    assert.equal(new Set(bases).size, bases.length);
    assert.ok(bases.every((base) => /^[a-z0-9]{3,8}$/.test(base)));
  });

  it("keeps usernames and passwords in the Excel export rows", () => {
    const rows = createdAccountsExcelRows([
      {
        entity: "كلية العلوم",
        username: "dean01",
        password: "abcd2345",
        kind: "DEAN",
        displayName: "عميد كلية العلوم",
      },
    ]);
    assert.deepEqual(rows, [
      {
        التشكيل: "كلية العلوم",
        "نوع الحساب": "حساب عميد",
        "اسم المستخدم": "dean01",
        "كلمة المرور": "abcd2345",
      },
    ]);
  });
});
