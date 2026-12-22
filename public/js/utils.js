// Letters that Unicode does not split into a base letter and an accent, so NFD leaves them.
const PLAIN_LETTERS = {
  ø: "o", æ: "ae", œ: "oe", ß: "ss", đ: "d", ð: "d", ł: "l", ı: "i", þ: "th",
};

// Lower case without accents, so "Oystein" finds "Øystein" and "Kalnins" finds "Kalniņš".
export function normalizeText(text) {
  if (!text) return "";
  return text
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[øæœßđðłıþ]/g, (letter) => PLAIN_LETTERS[letter]);
}

export function decodeHtmlEntities(value) {
  if (value == null) return "";
  const text = String(value);
  // Most names and tournament fields carry no entities; skip the eight replace passes.
  if (!text.includes("&")) return text;
  const decodeCodePoint = (code, radix) => {
    const point = Number.parseInt(code, radix);
    if (
      !Number.isInteger(point)
      || point < 0
      || point > 0x10FFFF
      || (point >= 0xD800 && point <= 0xDFFF)
    ) {
      return "\uFFFD";
    }
    return String.fromCodePoint(point);
  };
  return text
    .replace(/&#(\d+);/g, (_, code) => decodeCodePoint(code, 10))
    .replace(/&#x([\da-f]+);/gi, (_, code) => decodeCodePoint(code, 16))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function toNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export const TOURNAMENT_LEVEL_NA = "__na__";

export function normalizeTournamentLevel(value) {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text) return null;
  if (["nan", "none", "null", "na", "n/a"].includes(text.toLowerCase())) return null;
  const numeric = Number(text);
  if (Number.isFinite(numeric)) {
    return String(numeric);
  }
  return text;
}

export function getTournamentLevelKey(item) {
  return normalizeTournamentLevel(item?.tournament_level) || TOURNAMENT_LEVEL_NA;
}

export function getTournamentLevelLabel(value) {
  return value === TOURNAMENT_LEVEL_NA ? "N/A" : `Level ${value}`;
}

export function compareTournamentLevelKeys(a, b) {
  if (a === TOURNAMENT_LEVEL_NA && b === TOURNAMENT_LEVEL_NA) return 0;
  if (a === TOURNAMENT_LEVEL_NA) return 1;
  if (b === TOURNAMENT_LEVEL_NA) return -1;
  const numA = Number(a);
  const numB = Number(b);
  if (Number.isFinite(numA) && Number.isFinite(numB)) return numA - numB;
  return String(a).localeCompare(String(b));
}

export function parseOvertime(value) {
  if (value === true) return true;
  if (value === false || value == null) return false;
  const text = String(value).trim().toLowerCase();
  if (!text) return false;
  if (
    [
      "0",
      "0.0",
      "false",
      "no",
      "none",
      "null",
      "na",
      "no overtime",
      "regulation",
    ].includes(text)
  ) return false;
  return [
    "1",
    "1.0",
    "true",
    "yes",
    "y",
    "ot",
    "overtime",
    "over time",
    "sudden death",
  ].includes(text);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const numberFormat = new Intl.NumberFormat("en-US");

// Whole numbers with thousands separators: 14483 -> "14,483".
export function formatNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value ?? "");
  return numberFormat.format(num);
}

// "1 game", "1,783 games", "2 losses" (the plural is the word plus s unless given).
export function plural(count, one, many = `${one}s`) {
  return `${formatNumber(count)} ${Number(count) === 1 ? one : many}`;
}

// A count of whatever the view lists: "1 game", "12 games", "1 series", "12 series".
export function countItems(count, series = false) {
  return series ? plural(count, "series", "series") : plural(count, "game");
}

// One date style site-wide: "2021-12-05" -> "5 Dec 2021".
export function formatDate(dateStr) {
  if (!dateStr) return "-";
  const parts = String(dateStr).split("-");
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  const monthName = MONTHS[Number(month) - 1];
  if (!monthName || !Number(day)) return dateStr;
  return `${Number(day)} ${monthName} ${year}`;
}

export function formatDateRange(start, end) {
  const first = formatDate(start);
  const last = formatDate(end);
  if (first === last || last === "-") return first;
  return `${first} – ${last}`;
}

export function classifyStage(stage) {
  const text = normalizeText(stage);
  if (!text) return "other";
  // A whole word, so "Steampunk Playoff" is not a team event.
  if (/\bteams?\b/.test(text)) {
    return "round-robin";
  }
  if (
    text.includes("playoff") ||
    text.includes("knockout") ||
    text.includes("elimination") ||
    text.includes("bracket") ||
    text.includes("final") ||
    text.includes("semi") ||
    text.includes("quarter") ||
    text.includes("round of") ||
    text.includes("1/")
  ) {
    return "playoff";
  }
  if (text.includes("round") || text.includes("group") || text.includes("rr") || text.includes("league")) {
    return "round-robin";
  }
  return "other";
}

export function normalizeStageType(value, stage, tournamentName) {
  const text = normalizeText(value).replace(/_/g, "-");
  if (text === "playoff") return "playoff";
  if (text === "round-robin" || text === "round robin") return "round-robin";
  const stageText = normalizeText(stage);
  const tournText = normalizeText(tournamentName);
  // A whole word, so "Steampunk" is not a team event.
  const team = /\bteams?\b/;
  if (team.test(stageText) || team.test(tournText)) {
    return "round-robin";
  }
  return classifyStage(stage);
}

export function safeExternalUrl(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  try {
    const parsed = new URL(text);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch (err) {
    return "";
  }
}

export function normalizeStageName(stage, stageType) {
  if (!stage) return "";
  if (stageType === "round-robin") {
    const lowerStage = stage.toLowerCase();
    if (lowerStage === "playoff" || lowerStage === "playoffs") {
      return "Round-Robin";
    } else if (lowerStage.includes("playoff")) {
      return stage.replace(/playoffs?/gi, "Round-Robin");
    }
  }
  return stage;
}

export function debounce(fn, delay) {
  let timer;
  const debounced = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
  debounced.cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  return debounced;
}
