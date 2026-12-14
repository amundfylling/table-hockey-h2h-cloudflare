import { getChronologicalItems } from "./form.js?v=20260801-generational-run-v3";
import { opponentRecords } from "./insights.js";
import { formatDate } from "./utils.js";

const count = (n, unit) => `${n.toLocaleString("en-US")} ${unit}${n === 1 ? "" : "s"}`;

// Keep the actual run, so the poster can show its dates and scores as well as its length.
function winningRun(games) {
  let start = 0, best = 0, length = 0;
  games.forEach((game, i) => {
    if (game.result !== "A") start = i + 1;
    if (i + 1 - start > length) {
      best = start;
      length = i + 1 - start;
    }
  });
  return games.slice(best, best + length);
}

export function wrappedSeason(matches, primary = (id) => id, nameOf, keepPeakDay = false) {
  const games = getChronologicalItems(matches.filter((m) => m.year === "2026"));
  if (!games.length) return null;
  const rivals = opponentRecords(games, primary, nameOf)
    .sort((a, b) => b.games - a.games || a.id - b.id);
  const total = games.length;
  const wins = games.filter((g) => g.result === "A").length;
  const draws = games.filter((g) => g.result === "D").length;
  const losses = total - wins - draws;
  const goals = games.reduce((n, g) => n + g.goals_a, 0);
  const high = Math.max(...games.map((g) => g.goals_a));
  const events = new Set(games.map((g) => g.tournament_key)).size;
  const months = Array(12).fill(0);
  const days = new Map();
  for (const g of games) {
    const month = Number(g.date.slice(5, 7));
    if (month >= 1 && month <= 12) months[month - 1] += g.goals_a;
    days.set(g.date, (days.get(g.date) || 0) + 1);
  }
  const [date, busiest] = [...days].sort((a, b) => b[1] - a[1])[0];
  const run = winningRun(games);
  const streak = run.length;
  const showRun = streak >= 2 && !keepPeakDay;
  const peak = showRun ? run : games.filter((g) => g.date === date);
  const first = formatDate(peak[0].date);
  const last = formatDate(peak.at(-1).date);
  const span = first === last ? first : `${first.slice(0, -5)} – ${last}`;
  const rate = Number((100 * wins / total).toFixed(1)) + "%";
  const average = (goals / total).toFixed(2);
  const top = rivals.slice(0, 3);
  const rematches = rivals.filter((r) => r.games > 1).length;
  const cards = [
    {
      id: "season", label: "Season",
      caption: `${count(total, "game")} · ${count(wins, "win")} · ${rate} win rate`,
      detail: `${count(draws, "draw")}, ${losses} ${losses === 1 ? "loss" : "losses"}`,
    },
    {
      id: "goals", label: "Goals",
      caption: `${count(goals, "goal")} in ${count(total, "game")}`,
      detail: `${average} per game. Single-game high of ${high}.`,
    },
    {
      id: "rivals", label: "Rivals",
      caption: `${count(top[0].games, "game")} against ${top[0].name}`,
      detail: top.map((r) => `${r.name}, ${r.wins} W, ${r.draws} D, ${r.losses} L`).join(". "),
    },
    showRun
      ? { id: "streak", label: "Streak", caption: `${streak} wins in a row`, detail: span }
      : { id: "day", label: "Peak day", caption: `${count(busiest, "game")} on ${span}`,
        detail: "Busiest day of 2026" },
    {
      id: "opponents", label: "Opponents",
      caption: `${count(rivals.length, "opponent")} in ${count(events, "tournament")}`,
      detail: `${rivals.length - rematches} played once, ${rematches} played twice or more.`,
    },
  ];
  return {
    total, wins, draws, losses, rate, goals, average, high, top, streak, busiest, months,
    events, days: days.size, opponents: rivals.length, rematches, cards, span,
    peakGoals: peak.reduce((total, game) => total + game.goals_a, 0),
    scores: peak.map((g) => `${g.goals_a}–${g.goals_b}`),
    results: games.map((g) => g.result),
  };
}
