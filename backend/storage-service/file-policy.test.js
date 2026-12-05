import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedType, safeFilename } from "./file-policy.js";

test("only matching supported media signatures pass", () => {
  const pdf = Buffer.from("%PDF-1.7");
  assert.equal(allowedType(pdf, "application/pdf"), true);
  assert.equal(allowedType(pdf, "image/png"), false);
  assert.equal(allowedType(Buffer.from("<svg/>"), "image/svg+xml"), false);
});
test("filenames cannot contain path separators or header controls", () => {
  assert.match(safeFilename("../Unsafe\r\nName.pdf"), /^[a-zA-Z0-9_.-]+$/);
  assert.equal(safeFilename(".."), "download");
});
