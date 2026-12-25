import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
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

  it("accepts latin usernames and suggests stable prefixes", () => {
    assert.equal(isValidUsername("dean01"), true);
    assert.equal(isValidUsername("عميد"), false);
    assert.equal(suggestUsername("DEAN", 3), "dean03");
    assert.equal(suggestUsername("CENTER_DIRECTOR", 12), "center12");
  });
});
