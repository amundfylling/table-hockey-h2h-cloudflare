import assert from "node:assert/strict";
import test from "node:test";

globalThis.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
};
const { rivalryEdge } = await import("../public/js/insights.js");
const { state } = await import("../public/js/state.js");
const { rivalryFor, forecastFor } = await import("../public/js/summary.js");
const { matchupUrl, rankedRivalries, visibleRivalries } = await import("../public/js/rivalries.js");

test("a giant killer can trail on wins, and swapping preserves the credited player's points", () => {
  const a = { id: 1 }, b = { id: 2 };
  state.aliasMap.set(1, [1, 3]);
  state.playerFileCache.set(3, { opponents: { 2: {
    vs_rating: [40, 22, 31.25, 6], forecast: [0.7, 0.1, 0.2],
  } } });
  const edge = rivalryFor(a, b);
  assert.equal(edge.giant, true);
  assert.equal(edge.side, "b");
  assert.equal(edge.points, 18);
  assert.equal(edge.expected, 8.75);
  assert.equal(edge.excess, 9.25);
  assert.deepEqual(rivalryFor(b, a), { ...edge, side: "a" });
  assert.deepEqual(forecastFor(b, a), [0.2, 0.1, 0.7]);
  assert.equal(rivalryFor(a, { id: 4 }), null);
});

test("favorites can beat expectations but giant killers must have been underdogs", () => {
  for (const stats of [[10, 9, 5, 2], [100, 57, 54, 3]]) {
    assert.equal(rivalryEdge(stats).ranked, true);
    assert.equal(rivalryEdge(stats).giant, false);
  }
  for (const stats of [[9, 9, 2, 1], [20, 10, 8, 4], [200, 103, 98, 1]]) {
    assert.equal(rivalryEdge(stats).ranked, false);
    assert.equal(rivalryEdge(stats).giant, false);
  }
  for (const stats of [null, [], [4, 6, 2, 1], [20, 7, NaN, 1], [10, 8, 3, 0]]) {
    assert.equal(rivalryEdge(stats), null);
  }
});

test("leaderboard filters preserve rank, match both names and open grouped profiles", () => {
  const rows = rankedRivalries({
    fields: ["a", "b", "games", "points", "expected"],
    players: { 1: { ids: [1, 9], name: "Åsen" }, 2: { ids: [2, 6], name: "Jo" },
      3: { ids: [3], name: "Bo" } },
    rivalries: [[3, 2, 80, 62, 50], [1, 2, 40, 18, 8.75]],
  });
  const chosen = visibleRivalries(rows, { giants: true, query: "jo asen", min: 25 });
  assert.deepEqual(chosen.map((r) => r.rank), [2]);
  assert.equal(chosen[0].extra, 9.25);
  assert.equal(matchupUrl(chosen[0]), "./?p1=1&p2=2&p1g=1%2C9&p2g=2%2C6");
  assert.deepEqual(visibleRivalries(rows, { giants: true, query: "", min: 50 }), []);
});
