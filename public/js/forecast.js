// Turning the single-game forecast ([win, draw, loss] for player A) into playoff chances.

// A playoff game can't end drawn: a regulation draw goes to golden-goal overtime. In the
// backtest (25,200 overtime games) overtime split almost exactly like decided regulation
// games, so a drawn game is shared out as win : loss.
export function playoffGameChance([win, , loss]) {
  const decided = win + loss;
  return decided > 0 ? win / decided : 0.5;
}

// Chance that A wins a first-to-`winsNeeded` series (4 = best of 7), treating games as
// independent with the same chance p each.
export function seriesWinChance(p, winsNeeded = 4) {
  let total = 0;
  let ways = 1; // C(winsNeeded - 1 + k, k)
  for (let k = 0; k < winsNeeded; k += 1) {
    if (k > 0) ways = (ways * (winsNeeded - 1 + k)) / k;
    total += ways * p ** winsNeeded * (1 - p) ** k;
  }
  return total;
}

// Both the page and share image describe the same event. In a mixed series view
// use a named best-of-seven example. A playoff game always goes to a decision.
export function viewForecast(forecast, { playoff, series, bestOf = [] }) {
  if (!forecast) return null;
  if (!playoff) {
    const [win, draw, loss] = forecast;
    return { label: "If they met today · One game", win, draw, loss };
  }
  const length = series ? (bestOf.length === 1 ? Number(bestOf[0]) : 7) : 1;
  const win = seriesWinChance(playoffGameChance(forecast), (length + 1) / 2);
  const format = length === 1 ? "One playoff game" : `Best of ${length}`;
  return { label: `If they met today · ${format}`, win, draw: null, loss: 1 - win };
}
