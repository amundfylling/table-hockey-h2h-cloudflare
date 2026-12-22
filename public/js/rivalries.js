// The build supplies one row per qualifying pair in rank order. The page never
// needs to load the player files until someone opens a matchup.
import {
  matchesQuery, PAGE_SIZE, readParams, rowsFromTable, showMore, writeParams,
} from "./browse.js";
import { el } from "./dom.js";
import { debounce, decodeHtmlEntities, formatNumber } from "./utils.js";

const $ = (id) => document.getElementById(id);

export function rankedRivalries(data) {
  const players = new Map(Object.entries(data.players).map(([id, player]) => [
    Number(id), { ids: player.ids, name: decodeHtmlEntities(player.name) },
  ]));
  return rowsFromTable(data, "rivalries").map(({ a, b, games, points, expected }, index) => ({
    rank: index + 1,
    player: players.get(a),
    opponent: players.get(b),
    games, points, expected,
    extra: Math.round((points - expected) * 100) / 100,
    giant: expected < games / 2,
  }));
}

export function matchupUrl({ player, opponent }) {
  const params = new URLSearchParams({ p1: player.ids[0], p2: opponent.ids[0] });
  if (player.ids.length > 1) params.set("p1g", player.ids.join(","));
  if (opponent.ids.length > 1) params.set("p2g", opponent.ids.join(","));
  return `./?${params}`;
}

export function visibleRivalries(rows, { query, giants, min }) {
  return rows.filter((row) => row.games >= min && (!giants || row.giant)
    && matchesQuery(`${row.player.name} ${row.opponent.name}`, query));
}

function rivalryRow(row, max) {
  const { rank, player, opponent, giant, games, points, expected, extra } = row;
  return el("tr", {},
    el("td", { class: "num b-rank" }, formatNumber(rank)),
    el("td", { class: "b-player" },
      el("a", { href: matchupUrl(row) },
        el("strong", {}, player.name),
        el("span", { class: "r-opponent" }, " vs ", opponent.name)),
      giant ? el("span", { class: "r-giant" }, "Giant killer") : null,
      el("span", { class: "b-narrow" },
        el("span", { class: "b-sub" },
          `${formatNumber(games)} games · ${formatNumber(points)} pts · ${expected.toFixed(2)} expected`))),
    el("td", { class: "num b-wide" }, formatNumber(games)),
    el("td", { class: "num b-wide" }, expected.toFixed(2)),
    el("td", { class: "num b-wide" }, formatNumber(points)),
    el("td", { class: "num r-extra" }, `+${extra.toFixed(2)}`,
      el("span", { class: "r-track", "aria-hidden": "true" },
        el("span", { style: { width: `${100 * extra / max}%` } }))));
}

export async function initRivalries() {
  const title = "Most Unexpected Rivalries";
  $("b-title").textContent = title;
  document.title = `${title} · Table Hockey H2H`;
  $("ratings-link").removeAttribute("aria-current");
  $("rivalries-link").setAttribute("aria-current", "page");
  $("b-meta").replaceChildren(
    "Ranked by how many extra points the first player earned above pre-game predictions. ",
    "Giant killers were the underdogs overall. ",
    el("a", { href: "ratings.html#unexpected" }, "How rivalries qualify"));
  $("ratings-view").hidden = true;
  $("rivalries-view").hidden = false;

  const params = readParams();
  const query = $("r-query");
  const min = $("r-min");
  const buttons = document.querySelectorAll("[data-giants]");
  let giants = params.get("giants") === "1";
  query.value = params.get("q") || "";
  min.value = params.get("min") || "10";
  if (!min.value) min.value = "10";
  let shown = PAGE_SIZE;
  let rows;
  function render() {
    const list = visibleRivalries(rows, { query: query.value, giants, min: Number(min.value) });
    $("r-rows").replaceChildren(...list.slice(0, shown).map((row) => rivalryRow(row, rows[0].extra)));
    $("r-status").textContent = list.length
      ? `${formatNumber(list.length)} ${list.length === 1 ? "rivalry" : "rivalries"} · All-time ranks`
      : "No rivalries match these filters. Try another player or fewer games.";
    $("r-table").hidden = !list.length;
    $("r-more").hidden = shown >= list.length;
    $("r-more").textContent = `Show more (${formatNumber(Math.max(0, list.length - shown))} left)`;
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(giants === (button.dataset.giants === "1")));
    }
  }
  function update() {
    shown = PAGE_SIZE;
    writeParams({ view: "rivalries", q: query.value.trim(), giants: giants ? 1 : "",
      min: min.value === "10" ? "" : min.value });
    render();
  }

  try {
    const response = await fetch("data/unexpected.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    rows = rankedRivalries(await response.json());
    render();
    query.addEventListener("input", debounce(update, 150));
    min.addEventListener("change", update);
    for (const button of buttons) {
      button.addEventListener("click", () => {
        giants = button.dataset.giants === "1";
        update();
      });
    }
    $("r-more").addEventListener("click", () => {
      shown += PAGE_SIZE;
      showMore($("r-more"), $("r-rows"), render);
    });
  } catch (error) {
    console.error(error);
    $("r-status").textContent = "Could not load the rivalries. Refresh to try again.";
  } finally {
    $("main").removeAttribute("aria-busy");
  }
}
