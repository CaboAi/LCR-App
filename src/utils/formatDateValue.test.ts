import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDateValue } from "./formatDateValue";

for (const [locale, expected] of [
  ["en-US", "10/13/2026"],
  ["es-MX", "13/10/2026"],
]) {
  for (const timeZone of ["America/Mazatlan", "Pacific/Kiritimati"]) {
    test(`calendar date stays October 13 in ${locale} / ${timeZone}`, () => {
      assert.equal(
        formatDateValue("2026-10-13", { timeZone }, locale),
        expected,
      );
    });
  }
}
test("timestamp strings keep the requested local date conversion", () => {
  assert.equal(
    formatDateValue(
      "2026-10-13T00:00:00Z",
      { timeZone: "America/Mazatlan" },
      "en-US",
    ),
    "10/12/2026",
  );
});
test("Date and numeric inputs retain their instant semantics", () => {
  const midnight = new Date("2026-10-13T00:00:00Z");
  for (const value of [midnight, midnight.getTime()]) {
    assert.equal(
      formatDateValue(value, { timeZone: "America/Mazatlan" }, "es-MX"),
      "12/10/2026",
    );
  }
});
