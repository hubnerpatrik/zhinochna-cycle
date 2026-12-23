import test from "node:test";
import assert from "node:assert/strict";
import { rememberAccountName, withAccountName } from "../auth/account-name.js";

test("the first profile setup starts with the name typed at sign-up", () => {
  rememberAccountName("  Anna Nováková ");
  assert.deepEqual(withAccountName({ name: "", consultantName: "" }), { name: "Anna Nováková", consultantName: "" });
});

test("a name already in the profile or typed in the sheet wins over the account name", () => {
  rememberAccountName("Anna");
  assert.equal(withAccountName({ name: "Marta" }).name, "Marta");
});

test("no usable account name leaves the profile as it is", () => {
  for (const value of [undefined, null, 42, "   "]) {
    rememberAccountName(value);
    const profile = { name: "" };
    assert.equal(withAccountName(profile), profile);
  }
});
