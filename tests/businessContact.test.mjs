import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { BUSINESS_PHONE, BUSINESS_PHONE_E164, BUSINESS_PHONE_HREF } from "../app/data/businessContact.mjs";

test("all inquiries use the approved public contact number", () => {
  assert.equal(BUSINESS_PHONE, "(800) 200-3583");
  assert.equal(BUSINESS_PHONE_E164, "+18002003583");
  assert.equal(BUSINESS_PHONE_HREF, `tel:${BUSINESS_PHONE_E164}`);
});

test("application phone literals use only the approved public contact number", () => {
  const approved = new Set([BUSINESS_PHONE, BUSINESS_PHONE_E164]);
  const inspect = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = new URL(entry.name + (entry.isDirectory() ? "/" : ""), directory);
      if (entry.isDirectory()) inspect(file);
      else if (/\.(?:js|jsx|mjs|json)$/.test(entry.name)) {
        const text = readFileSync(file, "utf8");
        for (const [number] of text.matchAll(/\(\d{3}\) \d{3}-\d{4}|\+1\d{10}\b/g)) {
          assert.ok(approved.has(number), `Unexpected phone literal in ${file.pathname}`);
        }
      }
    }
  };
  inspect(new URL("../app/", import.meta.url));
  inspect(new URL("../components/", import.meta.url));
});
