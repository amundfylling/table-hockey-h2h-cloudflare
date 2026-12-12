// Tournament page (tournament.html?id=…): champion, upsets, playoff brackets and
// round-robin standings from the build's data/t/ files (see tournamentDataPath).
import { matchesQuery } from "./browse.js";
import { el } from "./dom.js";
import { initChrome } from "./chrome.js";
import { pageTitle } from "./page-title.js";
import { formatDateRange, tournamentDataPath, tournamentLabel } from "./date-range.js";
import { decodeHtmlEntities, formatNumber, safeExternalUrl } from "./utils.js";

const ID_RE = /^[1-9]\d{0,9}$/;
const ITHF_TOURNAMENT_URL = "https://stiga.trefik.cz/ithf/ranking/tournament.aspx?id=";

// The tournament's page in the ITHF world ranking, or "" when it has none.
function ithfTournamentUrl(ithf) {
  const id = String(ithf?.id ?? "");
  return ID_RE.test(id) ? ITHF_TOURNAMENT_URL + id : "";
}

function tournamentLinks(data) {
  const linked = new Set((data.linked || []).map(Number));
  const nameOf = (id) => decodeHtmlEntities(data.players?.[String(id)] || `Player ${id}`);
  const player = (id, className = "t-player") => {
    const name = nameOf(id);
    return linked.has(Number(id))
      ? el("a", { class: className, href: `./?p1=${id}` }, name)
      : el("span", { class: className }, name);
  };
  const matchup = (a, b) => {
    if (!linked.has(Number(a)) || !linked.has(Number(b))) return null;
    return el("a", {
      class: "t-matchup",
      href: `./?p1=${a}&p2=${b}`,
      "aria-label": `Head-to-head · ${nameOf(a)} vs ${nameOf(b)}`,
    }, "Head-to-head");
  };
  return { player, matchup };
}

function scoreText(a, b, ot) {
  return `${a}–${b}${ot ? " OT" : ""}`;
}

function renderHeader(data) {
  document.getElementById("t-title").textContent = data.name;
  const bits = [
    formatDateRange(data.date, data.end_date),
    [data.city, data.country].filter(Boolean).join(", "),
    data.level ? `Level ${data.level}` : "",
    `${formatNumber(Object.keys(data.players || {}).length)} players`,
    `${formatNumber(data.games)} ${data.games === 1 ? "game" : "games"}`,
  ].filter(Boolean);
  document.getElementById("t-meta").textContent = bits.join(" · ");
  const links = [];
  const url = safeExternalUrl(data.url);
  if (url) {
    let host = data.source || "";
    try { host = new URL(url).hostname; } catch { /* keep the source name */ }
    links.push(el("a", {
      href: url, target: "_blank", rel: "noopener noreferrer external",
    }, `Full results on ${host}`));
  }
  const ithfUrl = ithfTournamentUrl(data.ithf);
  if (ithfUrl) {
    links.push(el("a", {
      href: ithfUrl, target: "_blank", rel: "noopener noreferrer external",
      title: data.ithf.name ? `${decodeHtmlEntities(data.ithf.name)} in the ITHF world ranking` : null,
    }, "ITHF world ranking"));
  }
  if (links.length) {
    const source = document.getElementById("t-source");
    source.replaceChildren(...links.flatMap((link, index) => (index ? [" · ", link] : [link])));
    source.hidden = false;
  }
  // Two sources reported this event: the full event (and its champion) is on another page,
  // and this one holds the games only this source has.
  const full = data.part_of;
  if (full && ID_RE.test(String(full.id))) {
    const partOf = document.getElementById("t-part-of");
    partOf.replaceChildren(
      "Part of an event that two sources report. These are the games only one has; the full event and its champion are on ",
      el("a", { href: `tournament.html?id=${full.id}` }, tournamentLabel(full.name, full.date)),
      ".",
    );
    partOf.hidden = false;
  }
  document.title = pageTitle({ nameA: tournamentLabel(data.name, data.date) });
}

function renderPodium(data, player) {
  const podium = document.getElementById("t-podium");
  const cards = [];
  if (data.champion) {
    cards.push(el("div", { class: "panel t-podium-card is-champion" },
      el("span", { class: "eyebrow" }, "Champion"),
      player(data.champion, "t-podium-name")));
  }
  if (data.runner_up) {
    cards.push(el("div", { class: "panel t-podium-card" },
      el("span", { class: "eyebrow" }, "Runner-up"),
      player(data.runner_up, "t-podium-name")));
  }
  const goalsPerGame = data.games ? (data.goals / data.games).toFixed(1) : "0";
  cards.push(el("div", { class: "panel t-podium-card" },
    el("span", { class: "eyebrow" }, "Goals per game"),
    el("span", { class: "t-podium-num" }, goalsPerGame)));
  podium.replaceChildren(...cards);
  // The games on this page don't decide the title (a round robin the ITHF tie-breaks
  // differently, or a source that has the final wrong); the ITHF final table does.
  const note = document.getElementById("t-result-note");
  if (note && data.result_source === "ithf") {
    const ithfUrl = ithfTournamentUrl(data.ithf);
    note.replaceChildren("Champion and runner-up as in the ",
      ithfUrl
        ? el("a", { href: ithfUrl, target: "_blank", rel: "noopener noreferrer external" },
          "ITHF world ranking's final table")
        : "ITHF world ranking's final table",
      ".");
    note.hidden = false;
  }
}

function renderUpsets(data, { player, matchup }) {
  const upsets = data.upsets || [];
  if (!upsets.length) return;
  const list = document.getElementById("t-upsets");
  list.replaceChildren(...upsets.map((u) => el("li", { class: "t-upset" },
    el("span", { class: "t-upset-line" },
      player(u.winner), " beat ", player(u.loser), " ",
      el("span", { class: "t-score" }, scoreText(u.score[0], u.score[1], u.ot))),
    el("span", { class: "t-upset-meta" },
      [u.stage, `rated ${formatNumber(u.gap)} lower (${formatNumber(u.winner_rating)} vs ${formatNumber(u.loser_rating)})`]
        .filter(Boolean).join(" · ")),
      matchup(u.winner, u.loser))));
  document.getElementById("t-upsets-section").hidden = false;
}

function seriesCard(series, { player, matchup }) {
  const [a, b, winsA, winsB, games] = series;
  const single = games.length === 1;
  const side = (id, wins, won) => el("div", { class: `t-series-side${won ? " is-winner" : ""}` },
    player(id),
    el("span", { class: "t-series-wins" }, single ? String(games[0][id === a ? 0 : 1]) : String(wins)));
  return el("li", { class: "t-series" },
    side(a, winsA, winsA > winsB),
    side(b, winsB, winsB > winsA),
    single
      ? (games[0][2] ? el("p", { class: "t-series-games" }, "Overtime") : null)
      : el("p", { class: "t-series-games" },
        games.map(([ga, gb, ot]) => scoreText(ga, gb, ot)).join(" · ")),
    matchup(a, b));
}

function renderPlayoffs(data, links) {
  const { player } = links;
  const host = document.getElementById("t-playoffs");
  const sections = (data.brackets || []).map((bracket, index) => {
    const columns = bracket.rounds.map((round) => el("section", {
      class: "t-round",
      id: index === 0 && round.name === "Final" ? "t-final" : null,
    },
      el("h3", { class: "t-round-title" }, round.name),
      el("ol", { class: "t-series-list" }, round.series.map((s) => seriesCard(s, links)))));
    if (bracket.other.length) {
      columns.push(el("section", { class: "t-round" },
        el("h3", { class: "t-round-title" }, "Placement"),
        el("ol", { class: "t-series-list" }, bracket.other.map((s) => seriesCard(s, links)))));
    }
    const sub = bracket.champion
      ? el("span", { class: "sec-sub" }, "Won by ", player(bracket.champion))
      : null;
    return el("div", { class: "wrap section" },
      el("div", { class: "sec-head" }, el("h2", { class: "sec-title" }, bracket.label), sub),
      el("div", { class: "t-bracket" }, columns));
  });
  host.replaceChildren(...sections);
}

function standingsTable(rows, player, caption) {
  const head = el("tr", {},
    el("th", { scope: "col", class: "num" }, "#"),
    el("th", { scope: "col" }, "Player"),
    ...[["P", "Played"], ["W", "Won"], ["D", "Drawn"], ["L", "Lost"], ["Goals", "Goals for and against"],
      ["Pts", "Points"]]
      .map(([label, title]) => el("th", { scope: "col", class: "num" },
        el("abbr", { title }, label))));
  const body = rows.map((row, index) => el("tr", {},
    el("td", { class: "num" }, String(index + 1)),
    el("td", {}, player(row.id)),
    el("td", { class: "num" }, String(row.p)),
    el("td", { class: "num" }, String(row.w)),
    el("td", { class: "num" }, String(row.d)),
    el("td", { class: "num" }, String(row.l)),
    el("td", { class: "num" }, `${row.gf}–${row.ga}`),
    el("td", { class: "num t-pts" }, String(row.pts))));
  return el("div", { class: "panel t-table-wrap" },
    el("table", { class: "t-table" },
      el("caption", { class: "sr-only" }, caption),
      el("thead", {}, head),
      el("tbody", {}, body)));
}

// A few stages show open; a long list of qualifying groups starts folded so the
// bracket and upsets stay near the top.
function renderRoundRobin(data, player) {
  const host = document.getElementById("t-round-robin");
  const stages = data.round_robin || [];
  const startOpen = stages.length <= 2;
  const items = stages.map((stage) => {
    const many = stage.groups.length > 1;
    const playerCount = stage.groups.reduce((sum, rows) => sum + rows.length, 0);
    // Plain text: a link inside <summary> would be a control nested in a control.
    const leaderId = stage.groups.length === 1 ? stage.groups[0][0]?.id : null;
    const leader = leaderId
      ? `Top: ${decodeHtmlEntities(data.players?.[String(leaderId)] || `Player ${leaderId}`)}`
      : `${stage.groups.length} groups`;
    return el("details", { class: "t-stage", open: startOpen },
      el("summary", { class: "t-stage-summary" },
        el("span", { class: "t-stage-name" }, stage.name),
        el("span", { class: "sec-sub" }, `${formatNumber(playerCount)} players · ${leader}`)),
      el("div", { class: "t-groups" }, stage.groups.map((rows, index) => {
        const label = many ? `Group ${index + 1}` : stage.name;
        return el("div", { class: "t-group" },
          many ? el("h3", { class: "t-round-title" }, label) : null,
          standingsTable(rows, player, label));
      })));
  });
  host.replaceChildren(...(items.length ? [el("div", { class: "wrap section" },
    el("div", { class: "sec-head" },
      el("h2", { class: "sec-title" }, "Round-robin"),
      el("span", { class: "sec-sub" }, "Standings with 2 points for a win and 1 for a draw")),
    el("div", { class: "t-stages" }, items))] : []));
}

// Index the rendered rows, including players without a career link. A player can
// appear in several groups and playoff rounds, so each hit names its destination.
function initTournamentNavigation() {
  const nav = document.getElementById("t-jumps");
  for (const [id, text] of [
    ["t-final", "Final"], ["t-playoffs", "Bracket"], ["t-round-robin", "Standings"],
  ]) {
    const target = document.getElementById(id);
    if (!target?.childElementCount) continue;
    target.tabIndex = -1;
    nav.append(el("a", { href: `#${id}` }, text));
    nav.hidden = false;
  }

  const rows = Array.from(document.querySelectorAll(".t-table tbody tr, .t-series"), (row) => {
    const group = row.closest(".t-stage");
    const location = group
      ? [group.querySelector(".t-stage-name"), row.closest(".t-group").querySelector("h3")]
      : [row.closest(".section").querySelector("h2"), row.closest(".t-round").querySelector("h3")];
    const label = location.filter(Boolean).map((heading) => heading.textContent).join(" · ");
    const names = Array.from(row.querySelectorAll(".t-player"), (node) => node.textContent);
    return { row, group, label, names };
  });
  if (!rows.length) return;
  const finder = document.getElementById("t-find");
  const input = document.getElementById("t-query");
  const output = document.getElementById("t-hits");
  const count = document.getElementById("t-count");
  finder.hidden = false;
  input.addEventListener("input", () => {
    const query = input.value.trim();
    const hits = query ? rows.filter(({ names }) => names.some((n) => matchesQuery(n, query))) : [];
    count.textContent = !query ? "" : hits.length
      ? `${hits.length} ${hits.length === 1 ? "result" : "results"}`
      : "No player found. Try part of a surname.";
    output.replaceChildren(...hits.map(({ row, group, label, names }) =>
      el("button", {
        type: "button",
        onclick: () => {
          if (group) group.open = true;
          row.tabIndex = -1;
          row.focus({ preventScroll: true });
          row.scrollIntoView({ block: "center", inline: "nearest" });
        },
      }, el("strong", {}, names.join(" vs ")), el("span", {}, label))));
  });
}

// Keeps a page that names no known tournament out of search results. Not used for load errors,
// which can be passing.
function markNotFound() {
  const meta = document.createElement("meta");
  meta.name = "robots";
  meta.content = "noindex";
  document.head.append(meta);
}

function showError(message) {
  document.getElementById("t-title").textContent = "Tournament not found";
  document.getElementById("t-error-text").textContent = message;
  document.getElementById("t-error").hidden = false;
}

async function init() {
  initChrome();
  const main = document.getElementById("main");
  const id = new URLSearchParams(window.location.search).get("id") || "";
  try {
    if (!ID_RE.test(id)) {
      markNotFound();
      showError("This link does not name a tournament.");
      return;
    }
    const response = await fetch(tournamentDataPath(id));
    const bucket = response.ok ? await response.json() : null;
    const data = bucket?.[id];
    // The tournament's games are now on another source's page of the same event.
    if (data?.moved_to && ID_RE.test(String(data.moved_to))) {
      const target = new URL(window.location.href);
      target.searchParams.set("id", String(data.moved_to));
      window.location.replace(target);
      return;
    }
    if (!data) {
      if (response.ok) markNotFound();
      showError("We have no games recorded for this tournament.");
      return;
    }
    data.name = decodeHtmlEntities(data.name);
    const links = tournamentLinks(data);
    const { player } = links;
    renderHeader(data);
    renderPodium(data, player);
    renderUpsets(data, links);
    renderPlayoffs(data, links);
    renderRoundRobin(data, player);
    document.getElementById("t-content").hidden = false;
    initTournamentNavigation();
    // The target of a shared fragment only exists after the tournament loads.
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch (error) {
    console.error(error);
    showError("The tournament could not be loaded. Please refresh to try again.");
  } finally {
    main.removeAttribute("aria-busy");
  }
}

init();
