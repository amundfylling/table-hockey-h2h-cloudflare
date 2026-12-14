import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onRequest } from "../functions/wrapped.js";
import { chapters } from "../public/js/wrapped-story.js";

globalThis.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
};
const { wrappedSeason } = await import("../public/js/wrapped.js");

function game(day, opponent_id, goals_a, goals_b, tournament_key = "cup") {
  const date = `2026-01-0${day}`;
  return { date, ts: Date.parse(date), year: "2026", tournament_key, opponent_id,
    opponent_name: `Player ${opponent_id}`, goals_a, goals_b,
    result: goals_a > goals_b ? "A" : goals_a < goals_b ? "B" : "D" };
}

test("Wrapped only counts 2026, orders streaks, and combines opponents' alias records", () => {
  const data = wrappedSeason([
    game(4, 12, 2, 2), game(3, 11, 6, 4), game(1, 10, 0, 2, "open"),
    game(2, 12, 4, 1), game(5, 9, 2, 1),
    { ...game(6, 9, 3, 0), year: "2025" }, { ...game(7, 9, 9, 1), year: "2027" },
  ], (id) => id === 11 ? 12 : id, (id) => id === 12 ? "Jo" : "");
  assert.equal(data.total, 5);
  assert.deepEqual([data.wins, data.draws, data.losses, data.rate], [3, 1, 1, "60%"]);
  assert.equal(data.streak, 2);
  assert.deepEqual(data.scores, ["4–1", "6–4"]);
  assert.equal(data.span, "2 Jan – 3 Jan 2026");
  assert.deepEqual(data.results, ["B", "A", "A", "D", "A"]);
  assert.equal(data.rematches, 1);
  assert.equal(data.cards[3].id, "streak");
  assert.deepEqual([data.goals, data.high, data.average], [14, 6, "2.80"]);
  assert.deepEqual([data.days, data.events, data.opponents], [5, 2, 3]);
  assert.deepEqual(data.top.map((r) => r.name), ["Jo", "Player 9", "Player 10"]);
  assert.equal(data.top[0].games, 3);
  const pages = chapters(data);
  assert.deepEqual(pages.map((page) => page.poster), [0, 1, 4, 2, 3]);
  assert.match(pages[2].finding, /3 times/);
  assert.equal(pages[3].title, "Jo");
  assert.match(pages[3].finding, /2 wins ahead/);
  assert.match(pages[4].finding, /10 goals/);
});

test("a single scoreless game still tells a story without assuming a rematch or a streak", () => {
  const pages = chapters(wrappedSeason([game(1, 3, 0, 0)]));
  assert.equal(pages[0].title, "1 game");
  assert.equal(pages[1].title, "0 goals");
  assert.equal(pages[2].title, "1 opponent");
  assert.match(pages[3].finding, /drew/);
  assert.equal(pages[4].id, "day");
  assert.equal(pages[4].finding, "1 Jan 2026");
});

test("short seasons get five posters, including a peak playing date instead of a zero streak", () => {
  const data = wrappedSeason([
    { ...game(1, 3, 0, 0), round_number: 2 },
    { ...game(1, 3, 0, 2), round_number: 1 },
  ]);
  assert.equal(data.cards.length, 5);
  assert.equal(data.cards[3].id, "day");
  assert.equal(data.cards[3].caption, "2 games on 1 Jan 2026");
  assert.equal(data.rate, "0%");
  assert.equal(data.top.length, 1);
  assert.deepEqual(data.scores, ["0–2", "0–0"]);
  assert.equal(wrappedSeason([{ ...game(1, 1, 1, 2), year: "2024" }]), null);
});

test("monthly goals keep empty months, and old peak-day shares still use that day's games", () => {
  const december = { ...game(1, 4, 5, 1), date: "2026-12-01", ts: Date.parse("2026-12-01") };
  const games = [december, game(2, 2, 2, 0), game(1, 1, 1, 0), game(2, 3, 3, 2)];
  const data = wrappedSeason(games);
  assert.deepEqual(data.months, [6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5]);
  assert.equal(data.rematches, 0);
  assert.equal(data.streak, 4);
  const day = wrappedSeason(games, undefined, undefined, true);
  assert.equal(day.cards[3].id, "day");
  assert.equal(day.span, "2 Jan 2026");
  assert.deepEqual(day.scores, ["2–0", "3–2"]);
});

const html = readFileSync(new URL("../public/wrapped.html", import.meta.url), "utf8");
function head(query, id) {
  return onRequest({
    request: new Request("https://h2h.puck.no/wrapped?" + query),
    next: () => new Response(html, { headers: { "content-type": "text/html" } }),
    env: { ASSETS: { fetch: async () => Response.json({ player: { id, name: "A &amp; B <C>" } }) } },
  }).then((r) => r.text());
}

test("social previews escape names, keep the poster and format and drop unrelated parameters", async () => {
  const page = await head("p1=23&poster=rivals&format=story&extra=value", 23);
  assert.match(page, /og:title" content="A &amp; B &lt;C&gt; · 2026 Wrapped/);
  assert.match(page, /wrapped\?p1=23&amp;poster=rivals&amp;format=story"/);
  assert.ok(!page.includes("extra=value"));
  assert.match(page, /href="\/data\/h2h\/23.json"/);
  assert.equal(await head("p1=23", 25), html);
  assert.equal(await head("p1=abc", 23), html);
});
