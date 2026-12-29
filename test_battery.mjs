import assert from "node:assert/strict";
import { clockDuration, chargeCells, durationRange, durationMinutes, fullBattery, remainingMinutes as calc } from "./src/battery.ts";
const report = { tdp: 6, battery: "≈ 4 ч 00 мин", details: { "Расход, Вт": "10 W" } };
const battery = { percent: 50, wh: 23 };
assert.equal(calc(report, battery, "OLED"), 138);
assert.equal(calc(report, { percent: 50, wh: null }, "OLED"), 150);
assert.equal(calc(report, { percent: 50, wh: null }, "LCD"), 120);
assert.equal(calc({ ...report, details: {} }, battery, "OLED"), 120);
assert.equal(calc({ ...report, battery: "3-5 hours", details: {} }, battery, "OLED"), undefined);
assert.equal(calc(report, undefined, "LCD"), undefined);
assert.equal(calc(report, { percent: 0, wh: null }, "OLED"), 0);
console.log("Battery energy, LCD/OLED fallback, range and missing data OK");

assert.equal(durationMinutes("2 ч 30 мин"), 150);
assert.equal(durationMinutes("2 hours 30 minutes"), 150);
assert.equal(durationMinutes("2.5 hours"), 150);
assert.equal(durationMinutes("90 min"), 90);
assert.equal(durationMinutes("3-5 hours"), 0);
assert.equal(durationMinutes("1 h 75 min"), 0);
assert.equal(fullBattery("OLED", "12,5 W").minutes, 240);
assert.equal(fullBattery("LCD", "7–10 W").minutes, 0);

assert.deepEqual(durationRange("6.5 - 7 hours"), [390, 420]);
assert.deepEqual(durationRange("6.5 - 7 hours", 80), [312, 336]);
assert.deepEqual(durationRange("6,5–7 ч", 80), [312, 336]);
assert.deepEqual(durationRange("90-120 min", 50), [45, 60]);
for (const text of ["7-6 h", "3-5 W", "6-7", "4 h"]) assert.equal(durationRange(text), undefined);
assert.equal(durationRange("6-7 h", 101), undefined);

for (const width of [240, 243, 364, 365, 366, 480]) {
  for (let percent = 0; percent <= 100; percent++) {
    const cells = chargeCells(width, percent);
    assert.equal(cells.length, 20);
    const size = cells[0].size;
    cells.forEach(({x, size: actual, fill}, i) => {
      assert.equal(actual, size);
      assert.equal(x, cells[0].x + i * (size + 2));
      assert.ok(x >= 0 && x + size <= width && fill >= 0 && fill <= size);
    });
    assert.equal(cells.reduce((sum, cell) => sum + cell.fill, 0), Math.round(size * 20 * percent / 100));
  }
}

assert.equal(clockDuration(375), "6:15");
assert.equal(clockDuration(0), "0:00");
assert.equal(clockDuration(9), "0:09");
assert.equal(clockDuration(720), "12:00");
assert.equal(durationRange("6.5 - 7 hours", 80).map(clockDuration).join("–"), "5:12–5:36");
