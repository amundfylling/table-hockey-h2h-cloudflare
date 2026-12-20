import { state, elements, isSeriesMode, isSinglePlayerMode } from "./state.js";
import { formatDate, formatNumber } from "./utils.js";
import {
  enrichPlayerRecord,
  formatWorldRank,
  getAliasGroup,
  getPlayerById,
  getSelectionIds,
} from "./players.js";
import {
  computeSeriesSummary,
  buildPlayoffSeries,
} from "./series.js";
import { updateFormTitle, getChronologicalItems } from "./form.js?v=20260801-generational-run-v3";
import { getActiveFilterCount } from "./filters.js";
import { el, icon, ICONS, requestView } from "./dom.js";
import { createPlayerSwitcher, closePlayerSwitcher } from "./switcher.js";
import { viewForecast } from "./forecast.js";
import {
  buildVerdict,
  groupTournaments,
  lastName,
  longestStreak,
  monthYear,
  OPPONENT_MIN_GAMES,
  opponentRecords,
  rivalryEdge,
} from "./insights.js";

const DASH = "—";
const PCT = (value) => `${value.toFixed(1)}%`;

export function computeSummary(matches) {
  const summary = {
    total: matches.length,
    winsA: 0,
    winsB: 0,
    draws: 0,
    goalsA: 0,
    goalsB: 0,
    otGames: 0,
    otWinsA: 0,
    otWinsB: 0,
    tightWins: 0,
    tightLosses: 0,
    largestWin: null,
    largestLoss: null,
    firstDate: null,
    lastDate: null,
    tournaments: new Set(),
  };

  matches.forEach((match) => {
    summary.goalsA += match.goals_a;
    summary.goalsB += match.goals_b;

    if (match.result === "A") summary.winsA += 1;
    if (match.result === "B") summary.winsB += 1;
    if (match.result === "D") summary.draws += 1;

    if (match.overtime) {
      summary.otGames += 1;
      if (match.result === "A") summary.otWinsA += 1;
      if (match.result === "B") summary.otWinsB += 1;
    }

    if (match.goal_abs === 1) {
      if (match.result === "A") summary.tightWins += 1;
      if (match.result === "B") summary.tightLosses += 1;
    }

    if (match.result === "A") {
      if (!summary.largestWin || match.goal_diff > summary.largestWin.goal_diff) {
        summary.largestWin = match;
      }
    } else if (match.result === "B") {
      if (!summary.largestLoss || match.goal_diff < summary.largestLoss.goal_diff) {
        summary.largestLoss = match;
      }
    }

    if (match.date) {
      if (!summary.firstDate || match.ts < summary.firstDate.ts) {
        summary.firstDate = match;
      }
      if (!summary.lastDate || match.ts > summary.lastDate.ts) {
        summary.lastDate = match;
      }
    }

    if (match.tournament_key) {
      summary.tournaments.add(match.tournament_key);
    }
  });

  return summary;
}

function plural(count, one, many) {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

function stageLabel() {
  return {
    overall: "Overall",
    "round-robin": "Round-robin",
    playoff: isSeriesMode() ? "Playoff series" : "Playoff games",
  }[state.stageTab] || "Overall";
}

function getScopeLabel() {
  const stage = stageLabel();
  const prefix = isSinglePlayerMode() ? "Career" : "Head-to-head";
  const filtered = getActiveFilterCount() > 0 ? " · Filtered" : "";
  return `${prefix} · ${stage}${filtered}`;
}

function formatSpan(firstDate, lastDate) {
  if (!firstDate || !lastDate) return "";
  const firstYear = String(firstDate).slice(0, 4);
  const lastYear = String(lastDate).slice(0, 4);
  return firstYear === lastYear ? firstYear : `${firstYear}–${lastYear}`;
}

function birthYear(player) {
  const match = String(player?.date_of_birth || "").match(/(\d{4})/);
  const year = match ? Number(match[1]) : null;
  return year && year > 1920 && year < new Date().getFullYear() - 5 ? year : null;
}

export function formatPlayerPlace(player) {
  const enriched = player?.id != null ? enrichPlayerRecord(player) : player;
  return [enriched?.city, enriched?.country].filter(Boolean).join(", ");
}

function playerMeta(player, extra = []) {
  const enriched = player?.id != null ? enrichPlayerRecord(player) : player;
  return [formatPlayerPlace(enriched), formatWorldRank(enriched), ...extra].filter(Boolean).join(" · ");
}

function selectionIds(player) {
  if (!player?.id) return [];
  return player.ids?.length ? player.ids : getAliasGroup(Number(player.id));
}

function crumbs(items) {
  const nav = el("nav", { class: "crumbs", "aria-label": "Breadcrumb" });
  items.forEach((item, index) => {
    if (index) nav.append(el("span", { class: "sep", "aria-hidden": "true" }, "/"));
    nav.append(item.nav
      ? el("a", { href: "./", "data-nav": item.nav }, item.label)
      : el("span", { "aria-current": index === items.length - 1 ? "page" : null }, item.label));
  });
  return nav;
}

function itemSummary(items) {
  return isSeriesMode() ? computeSeriesSummary(items) : computeSummary(items);
}

// ── Matchup hero ────────────────────────────────────────────────────
function createWho(player, side) {
  const { trigger, popover } = createPlayerSwitcher(player, side, selectionIds(player));
  return el("div", { class: `who ${side}` },
    el("span", { class: "tick", "aria-hidden": "true" }),
    trigger,
    el("div", { class: "meta" }, playerMeta(player) || " "),
    popover);
}

// Every alias pairing carries the same career statistics. Use one copy, in A's orientation.
function pairStats(playerA, playerB, key, length, reverse) {
  const idsA = getAliasGroup(playerA.id);
  const idsB = getAliasGroup(playerB.id);
  for (const a of idsA) {
    for (const b of idsB) {
      const own = state.playerFileCache.get(a)?.opponents?.[String(b)]?.[key];
      if (Array.isArray(own) && own.length === length) return own;
      const other = state.playerFileCache.get(b)?.opponents?.[String(a)]?.[key];
      if (Array.isArray(other) && other.length === length) return reverse(other);
    }
  }
  return null;
}

export function forecastFor(playerA, playerB) {
  return pairStats(playerA, playerB, "forecast", 3, ([win, draw, loss]) => [loss, draw, win]);
}

export function rivalryFor(playerA, playerB) {
  return rivalryEdge(pairStats(playerA, playerB, "vs_rating", 4,
    ([games, points, expected, variance]) =>
      [games, games - points, Math.round((games - expected) * 100) / 100, variance]));
}

function createRivalry() {
  const edge = rivalryFor(state.playerA, state.playerB);
  if (!edge) return null;
  const { games, points, expected, excess, giant, ranked, side } = edge;
  const player = side === "a" ? state.playerA : state.playerB;
  const title = giant ? "Giant killer" : ranked ? "Above expectations" : "Against the ratings";
  const small = games < OPPONENT_MIN_GAMES;
  const scope = [state.playerA, state.playerB].some((p) => getAliasGroup(p.id).length > 1)
    ? "All years and profiles" : "All years";
  const text = giant && points < games / 2
    ? " trails on wins but earned " : giant ? " was the underdog overall and earned " : " earned ";
  const params = new URLSearchParams({ view: "rivalries" });
  if (ranked) {
    // The leaderboard displays the lowest eligible ID in each alias group.
    const names = [state.playerA, state.playerB].map((p) =>
      getPlayerById(getAliasGroup(p.id)[0])?.name || p.name);
    params.set("q", names.join(" "));
  }
  return el("section", { class: "rivalry-edge", dataset: { side }, "aria-label": title },
    el("div", { class: "edge-copy" },
      el("div", { class: "eyebrow" }, title, " · ", scope),
      el("p", {}, el("strong", {}, player.name), text,
        el("strong", {}, formatNumber(points)), points === 1 ? " point" : " points",
        " in ", formatNumber(games), games === 1 ? " game. " : " games. ",
        "The pre-game ratings predicted ", el("strong", {}, expected.toFixed(2)), "."),
      el("div", { class: "edge-note" },
        small ? `Rankings start at ${OPPONENT_MIN_GAMES} games. ` :
          ranked ? "A win earns 1 point, a draw ½. " : "No clear difference from the ratings. ",
        el("a", { href: `leaderboard.html?${params}` },
          ranked ? "See this rivalry’s rank →" : "Most Unexpected Rivalries →"))),
    el("div", { class: "edge-total" },
      el("b", {}, excess ? `+${excess.toFixed(2)}` : "0.00"),
      el("span", {}, "extra pts")));
}

export function currentForecast() {
  return viewForecast(forecastFor(state.playerA, state.playerB), {
    playoff: state.stageTab === "playoff",
    series: isSeriesMode(),
    bestOf: state.filters.bestOf,
  });
}

function createForecast(open) {
  const forecast = currentForecast();
  if (!forecast) return null;
  const { label, win, draw, loss } = forecast;
  const pct = (value) => `${Math.round(value * 100)}%`;
  const nameA = lastName(state.playerA.name);
  const nameB = lastName(state.playerB.name);
  return el("details", { class: "forecast", open },
    el("summary", {}, label),
    el("div", { class: "forecast-bar", "aria-hidden": "true" },
      el("span", { style: { width: `${win * 100}%`, background: "var(--a)" } }),
      draw == null ? null : el("span", {
        style: { width: `${draw * 100}%`, background: "var(--draw)" },
      }),
      el("span", { style: { width: `${loss * 100}%`, background: "var(--b)" } })),
    el("div", { class: "forecast-labels" },
      el("span", {}, el("b", {}, pct(win)), ` ${nameA}`),
      draw == null ? null : el("span", {}, `Draw ${pct(draw)}`),
      el("span", {}, `${nameB} `, el("b", {}, pct(loss)))),
    el("p", {}, "Based on current ratings and past meetings across all years. ",
      draw == null ? "Tied playoff games go to overtime. " : "",
      el("a", { href: "ratings" }, "How the forecast works")));
}

function createMatchupHero(items, summary) {
  const series = isSeriesMode();
  const { winsA, winsB, draws, total } = summary;
  const pctA = total ? (winsA / total) * 100 : 0;
  const pctD = total ? (draws / total) * 100 : 0;
  const pctB = total ? (winsB / total) * 100 : 0;
  const ordered = getChronologicalItems(items);
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const tournaments = summary.tournaments?.size || 0;

  const score = el("div", {
    class: "score",
    role: "img",
    "aria-label": `${state.playerA.name} ${formatNumber(winsA)}, ${state.playerB.name} ${formatNumber(winsB)}`,
  },
  el("span", { class: "num a hero-num--a" }, formatNumber(winsA)),
  el("span", { class: "dash", "aria-hidden": "true" }, "–"),
  el("span", { class: "num b hero-num--b" }, formatNumber(winsB)));

  const count = series ? "playoff series" : total === 1 ? "game" : "games";
  const facts = el("div", { class: "facts" },
    sectionJump("games", `${formatNumber(total)} ${count}`),
    draws ? el("span", {}, series ? `${draws} tied` : plural(draws, "draw", "draws")) : null,
    el("span", {}, formatSpan(first?.date, last?.end_date || last?.date)),
    sectionJump("tournaments", plural(tournaments, "tournament", "tournaments")));

  const bar = el("div", { class: "share-bar", "aria-hidden": "true" },
    el("span", { style: { width: `${pctA}%`, background: "var(--a)" } }),
    draws ? el("span", { style: { width: `${pctD}%`, background: "var(--draw)" } }) : null,
    el("span", { style: { width: `${pctB}%`, background: "var(--b)" } }));
  const winWord = series ? "series won" : "wins";
  const labels = el("div", { class: "share-labels" },
    el("span", {}, el("b", {}, PCT(pctA)), ` ${winWord}`),
    draws ? el("span", {}, `${PCT(pctD)} ${series ? "tied" : "drawn"}`) : null,
    el("span", {}, el("b", {}, PCT(pctB)), ` ${winWord}`));

  const groups = series ? [] : groupTournaments(items);
  const verdictParts = buildVerdict({
    ordered,
    nameA: state.playerA.name,
    nameB: state.playerB.name,
    unit: series ? "series" : "wins",
    tournaments: groups,
  });
  const verdict = el("p", { class: "verdict" },
    verdictParts.map((part) => (part.strong ? el("strong", {}, part.text) : part.text)));

  return el("div", { class: "matchup-hero" },
    el("div", { class: "board", dataset: { lead: winsA === winsB ? "tie" : winsA > winsB ? "a" : "b" } },
      createWho(state.playerA, "a"),
      el("div", { class: "mid" }, score),
      createWho(state.playerB, "b")),
    facts,
    el("div", { class: "share" },
      el("h2", { class: "share-title" },
        `${stageLabel()} record`),
      bar,
      labels),
    verdict);
}

// ── Tale of the tape: one bar per row split by share ────────────────
function tapeRow(label, a, b, options = {}) {
  const shareA = options.shareA ?? a;
  const shareB = options.shareB ?? b;
  const sum = shareA + shareB;
  const lead = shareA === shareB ? "" : shareA > shareB ? "a" : "b";
  const format = options.format || formatNumber;
  const value = (side, raw, sub) => el("span", {
    class: `v${side === "b" ? " r" : ""}${lead === side ? ` win ${side}` : ""}`,
  }, format(raw), sub ? el("span", { class: "tape-sub" }, sub) : null);
  const pctA = sum ? (shareA / sum) * 100 : 50;
  return el("div", { class: "tape-row" },
    el("div", { class: "tape-top" },
      value("a", a, options.subA),
      el("span", { class: "k" }, label),
      value("b", b, options.subB)),
    el("div", {
      class: `tape-bar${sum ? "" : " is-empty"}`,
      role: "img",
      "aria-label": sum ? `${label}: ${PCT(pctA)} to ${PCT(100 - pctA)}` : `${label}: none`,
    },
    sum ? el("span", { style: { width: `${pctA}%`, background: "var(--a)" } }) : null,
    sum ? el("span", { style: { width: `${100 - pctA}%`, background: "var(--b)" } }) : null,
    el("i")));
}

function seriesWins(games) {
  const series = buildPlayoffSeries(games);
  return {
    a: series.filter((item) => item.result === "A").length,
    b: series.filter((item) => item.result === "B").length,
  };
}

function biggestScore(item, side) {
  if (!item) return DASH;
  if (item.type === "series") {
    return side === "a" ? `${item.game_wins_a}–${item.game_wins_b}` : `${item.game_wins_b}–${item.game_wins_a}`;
  }
  return side === "a" ? `${item.goals_a}–${item.goals_b}` : `${item.goals_b}–${item.goals_a}`;
}

function margin(item) {
  if (!item) return 0;
  return item.type === "series"
    ? Math.abs((item.game_wins_a || 0) - (item.game_wins_b || 0))
    : Math.abs(item.goal_diff || 0);
}

function renderTape(items, summary) {
  const rows = [];
  const ordered = getChronologicalItems(items);
  const series = isSeriesMode();
  if (series) {
    rows.push(tapeRow("Series won", summary.winsA, summary.winsB));
    rows.push(tapeRow("Games won in series", summary.gameWinsA, summary.gameWinsB));
    rows.push(tapeRow("Goals in series", summary.goalsA, summary.goalsB));
  } else {
    rows.push(tapeRow("Wins", summary.winsA, summary.winsB));
    rows.push(tapeRow("Goals", summary.goalsA, summary.goalsB));
    rows.push(tapeRow("One-goal wins", summary.tightWins, summary.tightLosses));
    rows.push(tapeRow("Overtime wins", summary.otWinsA, summary.otWinsB));
    const playoffGames = items.filter((item) => item.stage_type === "playoff");
    if (playoffGames.length) {
      const won = seriesWins(playoffGames);
      rows.push(tapeRow("Playoff series won", won.a, won.b));
    }
  }
  rows.push(tapeRow("Longest win streak", longestStreak(ordered, "A"), longestStreak(ordered, "B")));
  const bigA = summary.largestWin;
  const bigB = summary.largestLoss;
  rows.push(tapeRow("Biggest win", biggestScore(bigA, "a"), biggestScore(bigB, "b"), {
    shareA: margin(bigA),
    shareB: margin(bigB),
    format: (value) => value,
    subA: bigA?.date ? formatDate(bigA.date) : "",
    subB: bigB?.date ? formatDate(bigB.date) : "",
  }));
  elements.summaryGrid.replaceChildren(...rows);
  const tapeSub = document.getElementById("tape-sub");
  if (tapeSub) {
    const unit = series ? "playoff series" : "games";
    const filtered = getActiveFilterCount() > 0 || state.stageTab !== "overall";
    tapeSub.textContent = `${filtered ? "" : "All "}${formatNumber(summary.total)} ${filtered ? `${unit} in this view` : unit} · tick marks 50/50`;
  }
}

// ── Player hero and key numbers ─────────────────────────────────────
function kpi(label, value, sub, className = "") {
  return el("div", { class: `kpi ${className}`.trim() },
    el("div", { class: "eyebrow" }, label),
    el("div", { class: "v" }, value),
    el("div", { class: "s" }, sub));
}

function createPlayerHero() {
  const player = enrichPlayerRecord(state.playerA);
  const firstEver = getChronologicalItems(state.baseMatches)[0];
  const born = birthYear(player);
  const meta = playerMeta(player, [
    born ? `Born ${born}` : "",
    firstEver?.date ? `Playing since ${monthYear(firstEver.date)}` : "",
  ]);
  const compare = el("button", {
    class: "btn primary",
    type: "button",
    onclick: () => requestView({ action: "compare-with" }),
  }, icon(ICONS.swap), "Compare with…");
  const ids = getSelectionIds(elements.playerA);
  const group = ids.length > 1 ? `&p1g=${ids.join(",")}` : "";
  const wrapped = el("a", {
    class: "btn wrapped-link",
    href: `wrapped?p1=${player.id}${group}`,
  }, icon(["M12 2v20M2 12h20M5 5l14 14M19 5L5 19"]), "2026 Wrapped");

  return el("div", { class: "player-hero" },
    crumbs([{ label: "Players", nav: "players" }, { label: player.name }]),
    el("div", { class: "p-top" },
      el("div", {},
        el("p", { class: "p-name" }, player.name),
        meta ? el("p", { class: "p-meta" }, meta) : null),
      el("div", { class: "actions" }, compare, wrapped)));
}

function createPlayerStats(items, summary) {
  const series = isSeriesMode();
  const { winsA, winsB, draws, total } = summary;
  const records = opponentRecords(items, (id) => getAliasGroup(id)[0]);
  const topTwo = records.slice(0, 2).reduce((sum, record) => sum + record.games, 0);
  const diff = summary.goalsA - summary.goalsB;
  const perItem = total ? diff / total : 0;

  return el("div", { class: "panel kpis" },
    kpi(series ? "Series" : "Games", sectionJump("games", formatNumber(total), series ? "series" : "games"),
      plural(summary.tournaments?.size || 0, "tournament", "tournaments")),
    kpi("Record", `${formatNumber(winsA)}–${formatNumber(draws)}–${formatNumber(winsB)}`,
      series ? "Won, tied, lost" : "Wins, draws, losses", "rec"),
    kpi("Win rate", total ? PCT((winsA / total) * 100) : DASH,
      total ? `${PCT(((winsA + draws / 2) / total) * 100)} counting ${series ? "ties" : "draws"} as half` : ""),
    series
      ? kpi("Games won", `${formatNumber(summary.gameWinsA)}–${formatNumber(summary.gameWinsB)}`,
        plural(summary.totalGames, "game played", "games played"))
      : kpi("Goals", `${formatNumber(summary.goalsA)}–${formatNumber(summary.goalsB)}`,
        `${perItem >= 0 ? "+" : "−"}${Math.abs(perItem).toFixed(2)} per game`),
    kpi("Opponents", sectionJump("opponents", formatNumber(records.length), "opponents"),
      records.length > 2 && total ? `${Math.round((topTwo / total) * 100)}% of ${series ? "series" : "games"} against two of them` : ""));
}

// Jump within the current filtered view without changing the share URL.
function sectionJump(key, label, unit = "") {
  return el("button", {
    type: "button", class: "section-jump", dataset: { jump: key },
    "aria-label": unit ? `${label} ${unit}` : null,
  }, label);
}

export function renderIntro() {
  elements.headline.textContent = isSinglePlayerMode()
    ? state.playerA.name
    : `${state.playerA.name} vs ${state.playerB.name}`;
  const intro = document.getElementById("summary-intro");
  intro.replaceChildren(isSinglePlayerMode() ? createPlayerHero() : crumbs([
    { label: "Head-to-head", nav: "home" },
    { label: `${lastName(state.playerA.name)} vs ${lastName(state.playerB.name)}` },
  ]));
}

// ── Shared ──────────────────────────────────────────────────────────
function renderMatchupResult(summary) {
  if (!elements.matchupResult) return;
  elements.matchupResult.hidden = isSinglePlayerMode() || !summary.total;
  if (elements.matchupResult.hidden) return;

  const { winsA, winsB, draws, total } = summary;
  const seriesMode = isSeriesMode();
  elements.matchupResultScope.textContent = getScopeLabel();

  if (winsA === winsB) {
    elements.matchupResultTitle.textContent = `Level at ${winsA}–${winsB}`;
    elements.matchupResult.dataset.leader = "tied";
  } else {
    const leaderIsA = winsA > winsB;
    const leader = leaderIsA ? state.playerA : state.playerB;
    elements.matchupResultTitle.textContent =
      `${leader.name} leads ${Math.max(winsA, winsB)}–${Math.min(winsA, winsB)}`;
    elements.matchupResult.dataset.leader = leaderIsA ? "a" : "b";
  }

  const unit = seriesMode ? "playoff series" : (total === 1 ? "game" : "games");
  const drawUnit = seriesMode ? "tied series" : (draws === 1 ? "draw" : "draws");
  elements.matchupResultDetail.textContent =
    `${formatNumber(total)} ${unit} · ${formatNumber(draws)} ${drawUnit}`;
}

// A short count-up on the matchup score; skipped for reduced motion and re-renders.
let lastAnimatedKey = "";
function animateHeroNumbers(hero, winsA, winsB) {
  const key = `${state.playerA?.id}:${state.playerB?.id}:${winsA}:${winsB}`;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduced || key === lastAnimatedKey || typeof requestAnimationFrame !== "function") {
    lastAnimatedKey = key;
    return;
  }
  lastAnimatedKey = key;
  const numA = hero.querySelector(".hero-num--a");
  const numB = hero.querySelector(".hero-num--b");
  if (!numA || !numB) return;
  const duration = 600;
  const start = performance.now();
  const step = (now) => {
    if (!hero.isConnected) return;
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - t) ** 3;
    numA.textContent = formatNumber(Math.round(winsA * eased));
    numB.textContent = formatNumber(Math.round(winsB * eased));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Slim sticky bar (phones) that keeps the matchup in view once the hero scrolls away.
function renderScoreBug(winsA, winsB) {
  const bug = document.getElementById("score-bug");
  if (!bug) return;
  const single = isSinglePlayerMode();
  const make = (className, text) => el("span", { class: className }, text);
  bug.replaceChildren(
    make("score-bug-name score-bug-name--a", state.playerA?.name || ""),
    make("score-bug-record", `${formatNumber(winsA)}–${formatNumber(winsB)}`),
    make(
      `score-bug-name score-bug-name--${single ? "field" : "b"}`,
      single ? "All opponents" : state.playerB?.name || ""
    )
  );
}

export function initScoreBug() {
  const hero = elements.summarySection;
  if (!hero || typeof IntersectionObserver !== "function") return;
  const observer = new IntersectionObserver(([entry]) => {
    const scrolledPast = !entry.isIntersecting && entry.boundingClientRect.bottom < 0;
    document.body.classList.toggle("show-score-bug", scrolledPast);
  });
  observer.observe(hero);
}

export function renderSummary(items) {
  updateFormTitle(items.length);
  if (!state.playerA || (!isSinglePlayerMode() && !state.playerB)) return;
  const single = isSinglePlayerMode();
  const summary = itemSummary(items);
  elements.record.hidden = true;
  renderMatchupResult(summary);

  if (elements.summaryScope) elements.summaryScope.textContent = getScopeLabel();
  elements.subhead.textContent = summary.total
    ? getScopeLabel()
    : "No games for this filter.";

  closePlayerSwitcher();
  const slot = document.getElementById("forecast-slot");
  const forecast = single ? null : createForecast(slot.querySelector("details")?.open);
  slot.replaceChildren(...[single ? null : createRivalry(), forecast].filter(Boolean));
  if (single) {
    elements.summaryHero.replaceChildren(createPlayerStats(items, summary));
    elements.summaryGrid.replaceChildren();
  } else {
    const hero = createMatchupHero(items, summary);
    elements.summaryHero.replaceChildren(hero);
    animateHeroNumbers(hero, summary.winsA, summary.winsB);
    renderTape(items, summary);
  }
  renderScoreBug(summary.winsA, summary.winsB);
}
