import { test } from "node:test";
import assert from "node:assert/strict";
import { trusted, userRoom, validUserId } from "./policy.js";

test("internal event authorization requires the configured token", () => {
  assert.equal(trusted("correct", "correct"), true);
  assert.equal(trusted("incorrect", "correct"), false);
  assert.equal(trusted("", ""), false);
});
test("rooms are scoped to validated numeric user identities", () => {
  assert.equal(validUserId("34"), true);
  assert.equal(validUserId("user:34"), false);
  assert.notEqual(userRoom("34"), userRoom("35"));
});
