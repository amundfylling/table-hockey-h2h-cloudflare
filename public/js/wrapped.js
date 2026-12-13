import { getChronologicalItems } from "./form.js?v=20260801-generational-run-v3";
import { longestStreak, opponentRecords } from "./insights.js";
import { formatDate } from "./utils.js";

const count = (n, unit) => `${n.toLocaleString("en-US")} ${unit}${n === 1 ? "" : "s"}`;

// Work from the same deduplicated, player-first results and game order as the profile.
// No assumptions about nationality, current rankings or which tournaments count as titles.
export function wrappedSeason(matches, primary, nameOf, keepPeakDay = false) {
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
  const streak = longestStreak(games, "A");
  const events = new Set(games.map((g) => g.tournament_key)).size;
  const days = new Map();
  for (const g of games) days.set(g.date, (days.get(g.date) || 0) + 1);
  const [date, busiest] = [...days].sort((a, b) => b[1] - a[1])[0];
  const rate = Number((100 * wins / total).toFixed(1)) + "%";
  const average = (goals / total).toFixed(2);
  const top = rivals.slice(0, 3);
  const cards = [
    { id: "season", label: "Season", caption: `${count(total, "game")} · ${count(wins, "win")} · ${rate} win rate`,
      detail: `${count(draws, "draw")}, ${losses} ${losses === 1 ? "loss" : "losses"}` },
    { id: "goals", label: "Goals", caption: `${count(goals, "goal")} in ${count(total, "game")}`,
      detail: `${average} per game · ${high} in a single game at best` },
    { id: "rivals", label: "Rivals", caption: `Most played · ${top[0].name} (${count(top[0].games, "game")})`,
      detail: top.slice(1).map((r) => `${r.name} (${count(r.games, "game")})`).join(", ") },
    streak >= 2 && !keepPeakDay
      ? { id: "streak", label: "Streak", caption: `${count(streak, "win")} in a row`,
        detail: "Longest winning streak of 2026" }
      : { id: "day", label: "Peak day", caption: `${count(busiest, "game")} on ${formatDate(date)}`,
        detail: "Busiest day of 2026" },
    { id: "opponents", label: "Opponents", caption: `${count(rivals.length, "opponent")} across ${count(events, "tournament")}`,
      detail: count(days.size, "playing day") },
  ];
  return { total, wins, draws, losses, rate, goals, average, high, top, streak, busiest,
    date: formatDate(date), events, days: days.size, opponents: rivals.length, cards };
}
