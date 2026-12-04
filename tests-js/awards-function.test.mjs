import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { MIN_FILL_MS, PER_IP_PER_HOUR, onRequestGet, onRequestPost, parseNominations } from "../functions/api/awards.js";
import { groupNominations, onRequestGet as resultsGet } from "../functions/api/awards/results.js";
import { resetSchemaFlag } from "../lib/awards-db.js";
import { CATEGORIES, nomineeKey } from "../public/js/awards-config.js";

// The slice of the D1 API the Functions use, over an in-memory SQLite database.
function fakeD1() {
  const sqlite = new DatabaseSync(":memory:");
  const statement = (sql, params = []) => ({
    bind: (...values) => statement(sql, values),
    all: async () => ({ results: sqlite.prepare(sql).all(...params) }),
    first: async () => sqlite.prepare(sql).get(...params) ?? null,
    run: async () => (sqlite.prepare(sql).run(...params), { success: true }),
    exec: () =>
      /^\s*select/i.test(sql)
        ? { results: sqlite.prepare(sql).all(...params) }
        : (sqlite.prepare(sql).run(...params), { results: [] }),
  });
  return {
    sqlite,
    prepare: (sql) => statement(sql),
    batch: async (statements) => {
      sqlite.exec("BEGIN");
      try {
        const out = statements.map((s) => s.exec());
        sqlite.exec("COMMIT");
        return out;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function post(env, body, ip = "203.0.113.7") {
  return onRequestPost({
    env,
    request: new Request("https://h2h.example/api/awards", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": ip },
      body: JSON.stringify(body),
    }),
  });
}

const human = (nominations) => ({ nominations, voter: "abcdef12-3456", website: "", elapsed: MIN_FILL_MS + 1000 });

test("nominee spellings that differ only in case, accents and spacing count as one", () => {
  assert.equal(nomineeKey("  Ola  Nordmann! "), nomineeKey("ola nordmann"));
  assert.equal(nomineeKey("Rainers Kalniņš"), nomineeKey("rainers kalnins"));
  assert.notEqual(nomineeKey("Bø"), nomineeKey("Bo"));
});

test("the form's nominations are checked and trimmed", () => {
  assert.ok(parseNominations({}).error);
  assert.ok(parseNominations({ nominations: { nope: { name: "A" } } }).error);
  assert.ok(parseNominations({ nominations: { sport: { name: "   " } } }).error);
  const { nominations } = parseNominations({
    nominations: { sport: { name: ` ${"x".repeat(200)} `, reason: "  bra\n\nspilt  " } },
  });
  assert.equal(nominations.length, 1);
  assert.equal(nominations[0].nominee.length, 80);
  assert.equal(nominations[0].reason, "bra spilt");
});

test("without a database the page is told the form is not open yet", async () => {
  const data = await (await onRequestGet({ env: {} })).json();
  assert.equal(data.ready, false);
  assert.equal((await post({}, human({ sport: { name: "A" } }))).status, 503);
});

test("nominations are stored privately and only counts come back", async () => {
  resetSchemaFlag();
  const db = fakeD1();
  const env = { AWARDS_DB: db };
  let response = await post(env, human({ sport: { name: "Ola Nordmann", reason: "Vant alt" }, fou: { name: "Kari" } }));
  assert.equal(response.status, 200);
  response = await post(env, human({ sport: { name: "ola  nordmann" }, bankett: { name: "Per" } }));
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.submissions, 2);
  assert.deepEqual(data.categories.sport, { nominations: 2, nominees: 1 });
  assert.deepEqual(data.categories.fou, { nominations: 1, nominees: 1 });
  assert.doesNotMatch(JSON.stringify(data), /Ola|Kari|Per|Vant/);

  const counts = await (await onRequestGet({ env })).json();
  assert.equal(counts.open, true);
  assert.equal(counts.submissions, 2);
  assert.doesNotMatch(JSON.stringify(counts), /Ola|Kari|Per/);

  // The IP is stored only as a hash.
  const rows = db.sqlite.prepare("SELECT ip_hash FROM award_submissions").all();
  assert.ok(rows.every((row) => /^[0-9a-f]{32}$/.test(row.ip_hash)));
});

test("bots get a fake success and nothing is stored", async () => {
  resetSchemaFlag();
  const db = fakeD1();
  const env = { AWARDS_DB: db };
  const trap = await post(env, { ...human({ sport: { name: "Spam" } }), website: "http://spam" });
  assert.equal((await trap.json()).ok, true);
  const fast = await post(env, { ...human({ sport: { name: "Spam" } }), elapsed: 200 });
  assert.equal((await fast.json()).ok, true);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM award_nominations").get().n, 0);
});

test("one network can send a generous but limited number of forms an hour", async () => {
  resetSchemaFlag();
  const env = { AWARDS_DB: fakeD1() };
  for (let i = 0; i < PER_IP_PER_HOUR; i += 1) {
    assert.equal((await post(env, human({ open: { name: `N${i}` } }))).status, 200);
  }
  assert.equal((await post(env, human({ open: { name: "One more" } }))).status, 429);
  assert.equal((await post(env, human({ open: { name: "Other net" } }), "198.51.100.1")).status, 200);
});

test("closing the nominations stops new forms", async () => {
  resetSchemaFlag();
  const env = { AWARDS_DB: fakeD1(), AWARDS_CLOSED: "1" };
  assert.equal((await post(env, human({ sport: { name: "A" } }))).status, 403);
  assert.equal((await (await onRequestGet({ env })).json()).open, false);
});

test("results need the admin token and group spellings", async () => {
  resetSchemaFlag();
  const env = { AWARDS_DB: fakeD1(), AWARDS_ADMIN_TOKEN: "s3cret" };
  await post(env, human({ sport: { name: "Ola Nordmann", reason: "Vant NM" } }));
  await post(env, human({ sport: { name: "ola nordmann" } }));
  await post(env, human({ sport: { name: "Ola Nordmann" }, hjemas: { name: "=cmd()" } }));

  const get = (headers = {}, query = "") =>
    resultsGet({ env, request: new Request(`https://h2h.example/api/awards/results${query}`, { headers }) });
  assert.equal((await get()).status, 401);
  assert.equal((await get({ authorization: "Bearer nope" })).status, 401);

  const data = await (await get({ authorization: "Bearer s3cret" })).json();
  assert.equal(data.submissions, 3);
  const sport = data.categories.find((c) => c.id === "sport");
  assert.deepEqual(sport.nominees, [
    { name: "Ola Nordmann", other_spellings: ["ola nordmann"], count: 3, reasons: ["Vant NM"] },
  ]);
  assert.equal(data.categories.length, CATEGORIES.length);

  const csv = await (await get({ authorization: "Bearer s3cret" }, "?format=csv")).text();
  assert.match(csv, /Sportspucken,Ola Nordmann,Vant NM/);
  // A formula-looking name is defused for spreadsheets.
  assert.match(csv, /Hjemåspucken,'=cmd\(\)/);
});

test("results are not served before the token is set", async () => {
  const response = await resultsGet({
    env: { AWARDS_DB: fakeD1() },
    request: new Request("https://h2h.example/api/awards/results", { headers: { authorization: "Bearer x" } }),
  });
  assert.equal(response.status, 503);
});

test("grouping keeps every category, even empty ones", () => {
  const groups = groupNominations([]);
  assert.deepEqual(groups.map((g) => g.id), CATEGORIES.map((c) => c.id));
  assert.ok(groups.every((g) => g.nominees.length === 0));
});
