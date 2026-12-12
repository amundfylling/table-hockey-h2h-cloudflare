import assert from "node:assert/strict";
import test from "node:test";

globalThis.document = {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
};
globalThis.window = {
  location: { search: "", href: "https://example.test/" },
  matchMedia: () => ({ matches: false, addEventListener: () => {} }),
};

const { state } = await import("../public/js/state.js");
const {
  getEffectiveAliasGroup,
  selectionsShareIdentity,
} = await import("../public/js/players.js");
const { applyFilters } = await import("../public/js/filters.js");
const { getSeriesGroupKey } = await import("../public/js/series.js");
const { sanitizeName } = await import("../public/js/share.js");
const { decodeHtmlEntities, parseOvertime } = await import("../public/js/utils.js");
const { fetchJson } = await import("../public/js/data.js");
const { buildOpponentSuggestions, buildSuggestions, careerAlternatives } = await import("../public/js/typeahead.js");
const {
  allowsGenerationalMotion,
  getCurrentWinStreak,
  getStreakPresentation,
} = await import("../public/js/form.js?v=20260801-generational-run-v3");

function resultItem(ts, result, extra = {}) {
  return {
    ts,
    date: `2026-01-${String(ts).padStart(2, "0")}`,
    source_match_id: String(ts),
    result,
    ...extra,
  };
}

test("explicit alias members stay scoped while grouped selections stay grouped", () => {
  state.aliasMap.clear();
  state.aliasMap.set(1307, [1307, 2164]);
  state.aliasMap.set(2164, [1307, 2164]);

  assert.deepEqual(getEffectiveAliasGroup(1307, [1307]), [1307]);
  assert.deepEqual(getEffectiveAliasGroup(1307, [1307, 2164]), [1307, 2164]);
  assert.equal(selectionsShareIdentity([1307], [2164]), true);
  assert.equal(selectionsShareIdentity([1307], [9999]), false);
});

test("one-goal filter checks games inside an aggregated playoff series", () => {
  state.stageTab = "playoff";
  state.filters = {
    yearFrom: "all",
    yearTo: "all",
    tournament: "all",
    tournamentLevels: [],
    stage: "all",
    search: "",
    otOnly: false,
    tightOnly: true,
    bestOf: [],
  };
  const withTightGame = { goal_abs: 3, games: [{ goal_abs: 1 }, { goal_abs: 4 }] };
  const withoutTightGame = { goal_abs: 1, games: [{ goal_abs: 2 }, { goal_abs: 4 }] };

  assert.deepEqual(applyFilters([withTightGame, withoutTightGame]), [withTightGame]);
});

test("ID-less recurring tournaments do not merge into one playoff series", () => {
  const base = {
    tournament_id: null,
    tournament_key: "name:annual cup",
    source_tournament_id: "",
    stage_id: null,
    source_stage_id: "",
    stage_sequence: 1,
    stage: "Final",
    round_number: 1,
    opponent_id: 2,
  };
  assert.notEqual(
    getSeriesGroupKey({ ...base, date: "2025-01-01" }),
    getSeriesGroupKey({ ...base, date: "2026-01-01" })
  );
  assert.equal(
    getSeriesGroupKey({ ...base, date: "2025-01-01" }),
    getSeriesGroupKey({ ...base, date: "2025-01-02" })
  );
  assert.equal(
    getSeriesGroupKey({ ...base, source_tournament_id: "cup-1", date: "2025-01-01" }),
    getSeriesGroupKey({ ...base, source_tournament_id: "cup-1", date: "2025-01-02" })
  );
});

test("share filenames preserve non-Latin names and always have a fallback", () => {
  assert.equal(sanitizeName("Алексей Иванов"), "Алексей_Иванов");
  assert.equal(sanitizeName("***", "player_42"), "player_42");
});

test("invalid numeric HTML entities cannot abort player normalization", () => {
  assert.equal(decodeHtmlEntities("A &#1114112; B"), "A � B");
  assert.equal(decodeHtmlEntities("&#xD800;"), "�");
  assert.equal(decodeHtmlEntities("&#128512;"), "😀");
});

test("overtime parsing does not invert explicit negative labels", () => {
  assert.equal(parseOvertime("no overtime"), false);
  assert.equal(parseOvertime("1.0"), true);
  assert.equal(parseOvertime("unverified"), false);
});

test("JSON loads honor caller cancellation", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener(
      "abort",
      () => reject(new DOMException("Aborted", "AbortError")),
      { once: true }
    );
  });
  try {
    const controller = new AbortController();
    const request = fetchJson("/large-player.json", 20000, controller.signal);
    controller.abort();
    await assert.rejects(request, (error) => error?.name === "AbortError");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("current win streak is chronological and stops at losses or draws", () => {
  const tenWins = Array.from({ length: 10 }, (_, index) => resultItem(index + 2, "A"));
  const unsorted = [...tenWins, resultItem(1, "B")].reverse();
  assert.equal(getCurrentWinStreak(unsorted), 10);
  assert.equal(getCurrentWinStreak([...unsorted, resultItem(12, "D")]), 0);
  assert.equal(getCurrentWinStreak([...unsorted, resultItem(12, "B")]), 0);
  assert.equal(getCurrentWinStreak(tenWins.slice(0, 9)), 9);
});

test("generational runs require a genuine canonical streak and current endpoint", () => {
  const earlierWins = Array.from({ length: 5 }, (_, index) => resultItem(index + 1, "A"));
  const recentWins = Array.from({ length: 5 }, (_, index) => resultItem(index + 7, "A"));
  const canonicalWithBreak = [
    ...earlierWins,
    resultItem(6, "B"),
    ...recentWins,
  ];
  const manufacturedView = [...earlierWins, ...recentWins];
  const manufactured = getStreakPresentation(manufacturedView, canonicalWithBreak);
  assert.equal(manufactured.viewStreak, 10);
  assert.equal(manufactured.canonicalStreak, 5);
  assert.equal(manufactured.isGenerational, false);

  const genuineRun = Array.from({ length: 15 }, (_, index) => resultItem(index + 1, "A"));
  const currentView = genuineRun.slice(-10);
  const genuine = getStreakPresentation(currentView, genuineRun);
  assert.equal(genuine.isGenerational, true);
  assert.equal(genuine.streak, 15);

  const staleView = genuineRun.slice(0, 10);
  assert.equal(getStreakPresentation(staleView, genuineRun).isGenerational, false);
});

test("generational celebration stays static for accessibility and hidden pages", () => {
  const visible = {
    supportsObserver: true,
    visibilityState: "visible",
    reducedMotion: false,
    forcedColors: false,
  };
  assert.equal(allowsGenerationalMotion(visible), true);
  assert.equal(allowsGenerationalMotion({ ...visible, reducedMotion: true }), false);
  assert.equal(allowsGenerationalMotion({ ...visible, forcedColors: true }), false);
  assert.equal(allowsGenerationalMotion({ ...visible, visibilityState: "hidden" }), false);
  assert.equal(allowsGenerationalMotion({ ...visible, supportsObserver: false }), false);
});

test("opponent suggestions search any player's opponents, most games first", () => {
  state.aliasMap.clear();
  state.playersById.clear();
  [
    { id: 1, name: "Andreas Ek", search_key: "andreas ek" },
    { id: 2, name: "Bjorn Li", search_key: "bjorn li" },
    { id: 3, name: "Anders Bo", search_key: "anders bo" },
  ].forEach((player) => state.playersById.set(player.id, player));
  const opponents = new Map([[1, { totalMatches: 4 }], [2, { totalMatches: 9 }], [3, { totalMatches: 12 }]]);

  assert.deepEqual(buildOpponentSuggestions("", opponents).map((item) => item.id), [3, 2, 1]);
  assert.deepEqual(buildOpponentSuggestions("and", opponents).map((item) => item.id), [3, 1]);
  assert.deepEqual(buildOpponentSuggestions("", opponents, 1).map((item) => item.totalMatches), [12]);
  assert.deepEqual(buildOpponentSuggestions("", new Map()), []);
  assert.equal(buildOpponentSuggestions("LI Björn", opponents)[0].id, 2);
  state.playersById.set(4, { id: 4, name: "Other Spelling", search_key: "other spelling" });
  state.aliasMap.set(2, [2, 4]);
  state.aliasMap.set(4, [2, 4]);
  assert.equal(buildOpponentSuggestions("spelling other", opponents)[0].id, 2);
  state.aliasMap.clear();
});

test("the finder accepts surname first and offers careers without suggesting self", () => {
  const saved = state.players;
  state.players = [
    { id: 42, name: "Rainers Kalniņš", search_key: "rainers kalnins" },
    { id: 43, name: "Finn Fries", search_key: "finn fries" },
  ];
  try {
    assert.equal(buildSuggestions("Kalnins  Rainers")[0].id, 42);
    assert.deepEqual(careerAlternatives("kalnins", [42]), []);
    assert.deepEqual(careerAlternatives("unknown", [42]), []);
    assert.deepEqual(careerAlternatives("", [42]), []);
    assert.equal(careerAlternatives("fries finn", [42])[0].careerOnly, true);
  } finally {
    state.players = saved;
  }
});

test("a URL gives a complete view, so Back and Forward reset what it leaves out", async () => {
  const { parseViewParams, restoreStateFromUrl } = await import("../public/js/url-state.js");
  const defaults = parseViewParams(new URLSearchParams(""));
  assert.equal(defaults.stageTab, "overall");
  assert.equal(defaults.playoffMode, "series");
  assert.deepEqual(defaults.filters.bestOf, []);
  assert.equal(defaults.filters.otOnly, false);

  const view = parseViewParams(new URLSearchParams(
    "stage=playoff&playoffMode=games&yearFrom=2020&yearTo=2018&ot=true&bestOf=5,7"
  ));
  assert.equal(view.stageTab, "playoff");
  assert.equal(view.playoffMode, "games");
  assert.deepEqual([view.filters.yearFrom, view.filters.yearTo], ["2018", "2020"]);
  assert.equal(view.filters.otOnly, true);
  assert.deepEqual(view.filters.bestOf, ["5", "7"]);

  // The previous view was on the Playoff tab in games mode; the next URL names neither.
  state.stageTab = "playoff";
  state.playoffMode = "games";
  state.filters.tightOnly = true;
  window.location.search = "?p1=3";
  restoreStateFromUrl();
  assert.equal(state.stageTab, "overall");
  assert.equal(state.playoffMode, "series");
  assert.equal(state.filters.tightOnly, false);
  window.location.search = "";
});

test("typing an exact name in the opponent box does not put that player in the URL", async () => {
  const { elements } = await import("../public/js/state.js");
  const { updateUrl } = await import("../public/js/url-state.js");
  const saved = {
    players: state.players,
    playersById: state.playersById,
    playerA: elements.playerA,
    playerB: elements.playerB,
    history: window.history,
    href: window.location.href,
    search: window.location.search,
    hash: window.location.hash,
  };
  const anna = { id: 1, name: "Anna" };
  const bo = { id: 2, name: "Bo" };
  state.players = [anna, bo];
  state.playersById = new Map([[1, anna], [2, bo]]);
  elements.playerA = { dataset: { playerId: "1" }, value: "Anna" };
  // Typed in full, but no suggestion was picked.
  elements.playerB = { dataset: {}, value: "Bo" };
  const written = [];
  window.history = {
    replaceState: (s, t, url) => written.push(String(url)),
    pushState: (s, t, url) => written.push(String(url)),
  };
  window.location.href = "https://example.test/?p1=1";
  window.location.search = "?p1=1";
  window.location.hash = "";
  try {
    // What the opponent box's reset handler calls on every keystroke.
    updateUrl(1, null, [1], []);
    let params = new URL(written.at(-1)).searchParams;
    assert.equal(params.get("p1"), "1");
    assert.equal(params.has("p2"), false);

    // Leaving the opponent out still reads it from the opponent box.
    updateUrl();
    params = new URL(written.at(-1)).searchParams;
    assert.equal(params.get("p2"), "2");
  } finally {
    state.players = saved.players;
    state.playersById = saved.playersById;
    elements.playerA = saved.playerA;
    elements.playerB = saved.playerB;
    window.history = saved.history;
    window.location.href = saved.href;
    window.location.search = saved.search;
    window.location.hash = saved.hash;
  }
});

test("a cancelled opponent list loads again instead of failing", async () => {
  const { loadOpponentsForPlayer, getOpponentBoxStatus } = await import("../public/js/data.js");
  state.aliasMap.clear();
  state.playerFileCache.clear();
  state.playerFileRequests.clear();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, { signal } = {}) => {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    return {
      ok: true,
      status: 200,
      json: async () => ({
        player: { id: 7, name: "Seven" },
        opponents: { 8: { summary: { total_matches: 3 } } },
      }),
    };
  };
  try {
    const controller = new AbortController();
    controller.abort();
    assert.equal(await loadOpponentsForPlayer(7, [7], controller.signal), true);
    assert.equal(getOpponentBoxStatus(), "ready");
    assert.equal(state.opponentsOfA.get(8)?.totalMatches, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
