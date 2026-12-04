// Puck Awards results for the federation: every nomination with its reason, grouped by
// category and nominee. Needs the Pages secret AWARDS_ADMIN_TOKEN, sent as
// "Authorization: Bearer <token>" (the /awards-results page does this). ?format=csv gives a
// spreadsheet of every nomination instead.
import { CATEGORIES, YEAR } from "../../../public/js/awards-config.js";
import { ensureSchema, json, readCounts, sha256Hex } from "../../../lib/awards-db.js";

// Compares hashes, so the time taken says nothing about how much of the token matched.
async function tokenMatches(given, expected) {
  if (!given || !expected) return false;
  const [a, b] = await Promise.all([sha256Hex(given), sha256Hex(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const csvCell = (value) => {
  const text = String(value ?? "");
  // A leading = + - @ would run as a formula when the file is opened in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function groupNominations(rows) {
  const byCategory = new Map(CATEGORIES.map((c) => [c.id, new Map()]));
  for (const row of rows) {
    const nominees = byCategory.get(row.category);
    if (!nominees) continue;
    let entry = nominees.get(row.nominee_key);
    if (!entry) {
      entry = { spellings: new Map(), count: 0, reasons: [] };
      nominees.set(row.nominee_key, entry);
    }
    entry.count += 1;
    entry.spellings.set(row.nominee, (entry.spellings.get(row.nominee) || 0) + 1);
    if (row.reason) entry.reasons.push(row.reason);
  }
  return CATEGORIES.map((category) => {
    const nominees = [...byCategory.get(category.id).values()]
      .map((entry) => {
        const spellings = [...entry.spellings.entries()].sort((a, b) => b[1] - a[1]);
        return {
          name: spellings[0][0],
          other_spellings: spellings.slice(1).map(([name]) => name),
          count: entry.count,
          reasons: entry.reasons,
        };
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "nb"));
    return { id: category.id, name: category.name, nominees };
  });
}

export async function onRequestGet({ request, env }) {
  const db = env.AWARDS_DB;
  if (!db || !env.AWARDS_ADMIN_TOKEN) {
    return json({ error: "Resultatsiden er ikke satt opp ennå (AWARDS_DB og AWARDS_ADMIN_TOKEN)." }, 503);
  }
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!(await tokenMatches(token, env.AWARDS_ADMIN_TOKEN))) {
    return json({ error: "Feil passord." }, 401, { "cache-control": "no-store" });
  }

  const url = new URL(request.url);
  const year = Number(url.searchParams.get("year")) || YEAR;
  await ensureSchema(db);
  const { results = [] } = await db
    .prepare(
      `SELECT s.created_at, s.voter, s.ip_hash, n.category, n.nominee, n.nominee_key, n.reason
       FROM award_nominations n JOIN award_submissions s ON s.id = n.submission_id
       WHERE n.year = ?1 ORDER BY s.created_at, n.id`,
    )
    .bind(year)
    .all();

  if (url.searchParams.get("format") === "csv") {
    const names = new Map(CATEGORIES.map((c) => [c.id, c.name]));
    const lines = [["tidspunkt", "kategori", "nominert", "begrunnelse", "enhet", "nett"].join(",")];
    for (const r of results) {
      lines.push(
        [r.created_at, names.get(r.category) || r.category, r.nominee, r.reason, r.voter, r.ip_hash]
          .map(csvCell)
          .join(","),
      );
    }
    return new Response(`\ufeff${lines.join("\r\n")}\r\n`, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="puck-awards-${year}.csv"`,
        "cache-control": "no-store",
        "x-robots-tag": "noindex",
      },
    });
  }

  const counts = await readCounts(db, year);
  return json(
    { year, submissions: counts.submissions, categories: groupNominations(results) },
    200,
    { "cache-control": "no-store" },
  );
}
