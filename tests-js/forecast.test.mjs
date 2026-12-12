import test from "node:test";
import assert from "node:assert/strict";
import { playoffGameChance, seriesWinChance, viewForecast } from "../public/js/forecast.js";

test("a drawn playoff game is shared out as win to loss", () => {
  assert.equal(playoffGameChance([0.43, 0.14, 0.43]), 0.5);
  assert.ok(Math.abs(playoffGameChance([0.6, 0.1, 0.3]) - 2 / 3) < 1e-12);
});

test("best of 7 between equals is even and favours the better player more than one game", () => {
  assert.ok(Math.abs(seriesWinChance(0.5) - 0.5) < 1e-12);
  assert.ok(seriesWinChance(0.6) > 0.6);
  assert.ok(Math.abs(seriesWinChance(0.6) - 0.710208) < 1e-6);
  assert.ok(Math.abs(seriesWinChance(0.3) + seriesWinChance(0.7) - 1) < 1e-12);
});

test("first to one is a single game", () => {
  assert.equal(seriesWinChance(0.37, 1), 0.37);
});

test("forecast names the selected format and reserves draws for ordinary games", () => {
  const raw = [0.6, 0.1, 0.3];
  assert.equal(viewForecast(raw, {}).draw, 0.1);
  assert.equal(viewForecast(null, {}), null);
  for (const [series, bestOf, length] of [
    [false, ["5"], 1], [true, ["1"], 1], [true, ["5"], 5],
    [true, ["3"], 3], [true, [], 7], [true, ["3", "5"], 7],
  ]) {
    const result = viewForecast(raw, { playoff: true, series, bestOf });
    assert.equal(result.draw, null);
    assert.equal(result.win + result.loss, 1);
    assert.equal(result.win, seriesWinChance(playoffGameChance(raw), (length + 1) / 2));
    assert.ok(result.label.includes(length === 1 ? "One playoff game" : `Best of ${length}`));
  }
});
