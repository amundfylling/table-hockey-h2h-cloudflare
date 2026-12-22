// How players are written in short. No DOM access, so any page can use it.

// "Matoušek ml." and "Vépy I" name a father or a son, so the suffix stays with the surname.
const SUFFIX = /^(?:(?:ml|st|jr|sr)\.?|i{1,3}|iv)$/i;

// ["Zdenek", "Matoušek ml."]: the given names, and the surname with any suffix.
export function splitName(name) {
  const parts = String(name || "").trim().split(/\s+/);
  const size = parts.length > 1 && SUFFIX.test(parts[parts.length - 1]) ? 2 : 1;
  return [parts.slice(0, -size).join(" "), parts.slice(-size).join(" ")];
}

export function lastName(name) {
  return splitName(name)[1];
}

// What to call each player in a matchup: the surname, the first name when both share it, or
// the whole name when that is the same too. Short names go through unchanged.
export function shortNames(nameA, nameB) {
  const same = ([a, b]) => a.toLowerCase() === b.toLowerCase();
  const full = [nameA, nameB].map((name) => String(name || "").trim());
  const surnames = full.map(lastName);
  if (!same(surnames)) return surnames;
  const firstNames = full.map((name) => name.split(/\s+/)[0]);
  return same(firstNames) ? full : firstNames;
}
