// Puck Awards nominations (awards.html).
// GET  /api/awards  -> whether nominations are open, and per category how many nominations
//                      and distinct nominees there are. Never names or reasons.
// POST /api/awards  -> stores one person's nominations privately in D1 (AWARDS_DB).
// The results are read by the federation at /awards-results (see ./awards/results.js).
import {
  CATEGORY_IDS,
  NAME_MAX,
  REASON_MAX,
  YEAR,
  isOpen,
  nomineeKey,
} from "../../public/js/awards-config.js";
import { ensureSchema, json, readCounts, sha256Hex } from "../../lib/awards-db.js";

// Spam guards. A whole banquet hall can share one IP, so the per-IP limit is generous: it
// stops a script, not a table of friends.
export const PER_IP_PER_HOUR = 30;
export const MIN_FILL_MS = 2500;
const MAX_BODY = 8 * 1024;
const VOTER_RE = /^[a-z0-9-]{8,64}$/i;

const clean = (value, max) =>
  String(value ?? "")
    // Control characters and runs of whitespace become one space.
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim()
    .slice(0, max);

// The nominations in a request body, or an error message for the person filling in the form.
export function parseNominations(body) {
  const raw = body?.nominations;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: "Skjemaet kom ikke fram riktig. Prøv igjen." };
  }
  const nominations = [];
  for (const [category, entry] of Object.entries(raw)) {
    if (!CATEGORY_IDS.has(category)) return { error: "Ukjent kategori." };
    const nominee = clean(entry?.name, NAME_MAX);
    if (!nominee) continue;
    const key = nomineeKey(nominee);
    if (!key) continue;
    nominations.push({ category, nominee, key, reason: clean(entry?.reason, REASON_MAX) || null });
  }
  if (!nominations.length) return { error: "Nominer noen i minst én kategori." };
  return { nominations };
}

function closed(env) {
  return !isOpen(new Date(), env.AWARDS_CLOSED === "1" || env.AWARDS_CLOSED === "true");
}

export async function onRequestGet({ env }) {
  if (!env.AWARDS_DB) return json({ year: YEAR, open: false, ready: false }, 200);
  const counts = await readCounts(env.AWARDS_DB);
  return json(
    { year: YEAR, open: !closed(env), ready: true, ...counts },
    200,
    { "cache-control": "public, max-age=30" },
  );
}

export async function onRequestPost({ request, env }) {
  const db = env.AWARDS_DB;
  if (!db) return json({ error: "Nominasjonene er ikke åpnet ennå." }, 503);
  if (closed(env)) return json({ error: "Nominasjonene er stengt." }, 403);

  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY) return json({ error: "For mye tekst." }, 413);
  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: "For mye tekst." }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: "Skjemaet kom ikke fram riktig. Prøv igjen." }, 400);
  }

  const parsed = parseNominations(body);
  if (parsed.error) return json({ error: parsed.error }, 400);

  // A filled-in hidden field or a form sent within a blink is a bot: answer as if it worked
  // so it learns nothing, and store nothing.
  if (body.website || Number(body.elapsed) < MIN_FILL_MS) {
    return json({ ok: true, year: YEAR, ...(await readCounts(db)) });
  }

  await ensureSchema(db);
  const ip = request.headers.get("cf-connecting-ip") || "";
  // The IP is kept only as a salted hash, enough to rate-limit and spot ballot stuffing.
  const ipHash = ip ? (await sha256Hex(`${YEAR}:${env.AWARDS_SALT || "puck"}:${ip}`)).slice(0, 32) : null;
  const now = new Date();
  if (ipHash) {
    const since = new Date(now.getTime() - 3600_000).toISOString();
    const recent = await db
      .prepare(`SELECT COUNT(*) AS n FROM award_submissions WHERE ip_hash = ?1 AND created_at > ?2`)
      .bind(ipHash, since)
      .first();
    if ((recent?.n ?? 0) >= PER_IP_PER_HOUR) {
      return json({ error: "Mange nominasjoner herfra den siste timen. Prøv igjen senere." }, 429);
    }
  }

  const id = crypto.randomUUID();
  const voter = VOTER_RE.test(String(body.voter || "")) ? String(body.voter) : null;
  const country = String(request.cf?.country || "").slice(0, 2) || null;
  await db.batch([
    db
      .prepare(
        `INSERT INTO award_submissions (id, year, created_at, voter, ip_hash, country)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
      )
      .bind(id, YEAR, now.toISOString(), voter, ipHash, country),
    ...parsed.nominations.map((n) =>
      db
        .prepare(
          `INSERT INTO award_nominations (submission_id, year, category, nominee, nominee_key, reason)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
        )
        .bind(id, YEAR, n.category, n.nominee, n.key, n.reason),
    ),
  ]);
  return json({ ok: true, year: YEAR, ...(await readCounts(db)) });
}
