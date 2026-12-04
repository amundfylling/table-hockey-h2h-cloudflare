// Storage for Puck Awards nominations (functions/api/awards*): a D1 database bound as AWARDS_DB.
// Nothing here is public; the open endpoint only ever returns counts.
import { YEAR } from "../public/js/awards-config.js";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS award_submissions (
    id TEXT PRIMARY KEY,
    year INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    voter TEXT,
    ip_hash TEXT,
    country TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS award_submissions_ip ON award_submissions (ip_hash, created_at)`,
  `CREATE TABLE IF NOT EXISTS award_nominations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    submission_id TEXT NOT NULL,
    year INTEGER NOT NULL,
    category TEXT NOT NULL,
    nominee TEXT NOT NULL,
    nominee_key TEXT NOT NULL,
    reason TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS award_nominations_year ON award_nominations (year, category)`,
];

// Tables are made on first use, so a new database needs no setup step. Once per isolate.
let ready = null;
export function ensureSchema(db) {
  if (!ready) {
    ready = db.batch(SCHEMA.map((sql) => db.prepare(sql))).catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

// For tests: forget that the schema was made.
export function resetSchemaFlag() {
  ready = null;
}

export async function readCounts(db, year = YEAR) {
  await ensureSchema(db);
  const [byCategory, submissions] = await db.batch([
    db
      .prepare(
        `SELECT category, COUNT(*) AS nominations, COUNT(DISTINCT nominee_key) AS nominees
         FROM award_nominations WHERE year = ?1 GROUP BY category`,
      )
      .bind(year),
    db.prepare(`SELECT COUNT(*) AS n FROM award_submissions WHERE year = ?1`).bind(year),
  ]);
  const categories = {};
  for (const row of byCategory.results || []) {
    categories[row.category] = { nominations: row.nominations, nominees: row.nominees };
  }
  return { submissions: submissions.results?.[0]?.n ?? 0, categories };
}

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "x-robots-tag": "noindex",
      ...headers,
    },
  });
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
