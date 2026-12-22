// Bugs in names, wording and search that visitors could see, one test each. Bugs that take a
// click or a key press to see are in scripts/interaction-check.mjs.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, cpSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

globalThis.document = {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
};
globalThis.window = {
  location: { search: "", href: "https://example.test/" },
  matchMedia: () => ({ matches: false, addEventListener: () => {} }),
};

const { lastName, shortNames, splitName } = await import("../public/js/names.js");
const { buildVerdict } = await import("../public/js/insights.js");
const { matchupStory, playerStory } = await import("../public/js/story-lines.js");
const { countItems, normalizeText, plural } = await import("../public/js/utils.js");
const { matchesQuery } = await import("../public/js/browse.js");
const { sortOpponents } = await import("../public/js/opponents.js");
const { formatMatchCountText } = await import("../public/js/table.js");
const { drawPoster } = await import("../public/js/wrapped-art.js");
const { versionScripts } = await import("../scripts/version-scripts.mjs");

const games = (results) => [...results].map((result, i) => ({
  result, year: "2024", date: `2024-01-${String(i + 1).padStart(2, "0")}`, ts: i + 1,
}));
const verdict = (results, options = {}) => buildVerdict({
  ordered: games(results), nameA: "Magnus Klippen", nameB: "Herman Steen", ...options,
}).map((part) => part.text).join("");

test("a surname keeps its ml., st., Jr. or II", () => {
  assert.equal(lastName("Zdenek Matoušek ml."), "Matoušek ml.");
  assert.equal(lastName("Peter Palušík st"), "Palušík st");
  assert.equal(lastName("Roberts Suharevs Jr."), "Suharevs Jr.");
  assert.equal(lastName("Petr Zahradník II"), "Zahradník II");
  assert.deepEqual(splitName("Jānis Dāvis Liepiņš"), ["Jānis Dāvis", "Liepiņš"]);
  assert.deepEqual(splitName("Li"), ["", "Li"]);
  assert.equal(lastName(undefined), "");
});

test("players who share a surname get names that differ", () => {
  assert.deepEqual(shortNames("Magnus Klippen", "Amund Risa Fylling"), ["Klippen", "Fylling"]);
  assert.deepEqual(shortNames("Øystein Klippen", "Vegard Klippen"), ["Øystein", "Vegard"]);
  assert.deepEqual(shortNames("Jan Vacula st.", "Jan Vacula ml."), ["Vacula st.", "Vacula ml."]);
  assert.deepEqual(shortNames("Espen Bo Moe", "Espen Moe"), ["Espen Bo Moe", "Espen Moe"]);
  // Names that are short already stay as they are.
  assert.deepEqual(shortNames("Øystein", "Vegard"), ["Øystein", "Vegard"]);
  assert.deepEqual(shortNames("Vacula st.", "Vacula ml."), ["Vacula st.", "Vacula ml."]);
});

test("the verdict and the story rail say which namesake leads", () => {
  assert.equal(verdict("AAB", { nameB: "Øystein Klippen" }), "Magnus leads by 1 win.");
  const story = matchupStory({
    ordered: games("AAB"), nameA: "Magnus Klippen", nameB: "Øystein Klippen",
    seasons: [{ year: "2023", a: 1, b: 0, d: 0 }, { year: "2024", a: 1, b: 1, d: 0 }],
  });
  assert.equal(story.record, "Magnus leads 2–1");
  assert.equal(story.seasons, "Magnus won 1 of 2 seasons");
});

test("the verdict ends in one full stop and counts series as series", () => {
  assert.equal(verdict("AB"), "Dead level after 2 meetings.");
  assert.equal(verdict("AB", { series: true }), "Dead level after 2 playoff series.");
  assert.equal(verdict("AAB", { series: true }), "Klippen leads by 1 series.");
  assert.equal(verdict("AAAB", { series: true }), "Klippen leads by 2 series.");
  assert.equal(verdict("AAAB"), "Klippen leads by 2 wins.");
  assert.equal(verdict("B"), "One meeting so far, and Steen won it.");
  assert.equal(verdict("B", { series: true }), "One playoff series so far, and Steen won it.");
});

test("a rating is only called a career high when there is a peak to compare it with", () => {
  const story = (rating) => playerStory({ ordered: games("AB"), rating }).rating;
  assert.equal(story({ rating: 1775, peak: null }), "Rated 1,775");
  assert.equal(story({ rating: 1775, peak: { rating: 1775, date: "2024-01-02" } }),
    "At a career high of 1,775");
  assert.equal(story({ rating: 1775, peak: { rating: 1801, date: "2023-05-02" } }),
    "1,775 now, peak 1,801 in May 2023");
});

test("the rail names the same rivals as the page when it counts playoff series", () => {
  const record = (name, played, wins) => ({ name, games: played, wins, losses: played - wins, draws: 0 });
  // It takes 8 series to count, so the 7 straight wins over Eriksson do not make a best rival.
  const records = [record("Per Berg", 12, 6), record("Ola Dahl", 10, 8), record("Jon Lie", 9, 2),
    record("Eva Eriksson", 7, 7)];
  const story = playerStory({ ordered: games("AB"), series: true, records });
  assert.equal(story.rivals, "Best against Dahl (80%), toughest Lie (22%)");
});

test("search finds Ø, Æ, Ł and Đ typed on a keyboard without them", () => {
  assert.equal(normalizeText("Øystein Sæther"), "oystein saether");
  assert.equal(normalizeText("ŁUKASZ Đurić Weiß"), "lukasz duric weiss");
  assert.ok(matchesQuery("Øystein Klippen", "oystein klippen"));
  assert.ok(matchesQuery("Øystein Klippen", "øystein"));
  assert.ok(matchesQuery("Kalniņš", "KALNINS"));
});

test("opponents sort by name with accented letters in their place", () => {
  const names = ["Åke Berg", "Zoltan Szabó", "Øyvind Lie", "Adam Papež", "Žernov Ivan", "Per Moe"];
  const sorted = (dir) => sortOpponents(names.map((name) => ({ name, games: 1 })), "name", dir)
    .map((opponent) => opponent.name);
  const expected = ["Adam Papež", "Åke Berg", "Øyvind Lie", "Per Moe", "Žernov Ivan", "Zoltan Szabó"];
  assert.deepEqual(sorted("asc"), expected);
  assert.deepEqual(sorted("desc"), [...expected].reverse());
});

test("one of something is singular", () => {
  assert.equal(plural(1, "game"), "1 game");
  assert.equal(plural(1783, "game"), "1,783 games");
  assert.equal(plural(0, "loss", "losses"), "0 losses");
  assert.equal(countItems(1, true), "1 series");
  assert.equal(countItems(1), "1 game");
  assert.equal(formatMatchCountText(0, 1, 1), "Showing 1–1 of 1 game");
  assert.equal(formatMatchCountText(0, 50, 1783), "Showing 1–50 of 1,783 games");
});

test("the Wrapped poster prints the surname, not its ml.", () => {
  const drawn = [];
  const context = new Proxy({}, {
    get: (_, key) => key === "fillText" ? (text) => drawn.push(String(text))
      : key === "measureText" ? () => ({ width: 100, actualBoundingBoxAscent: 50 })
        : () => {},
    set: () => true,
  });
  const card = {
    cards: [{ id: "season" }], total: 2, rate: "50%", results: ["A", "B"], wins: 1, draws: 0, losses: 1,
  };
  drawPoster({ getContext: () => context }, card, "Zdenek Matoušek ml.", 0, false);
  assert.ok(drawn.includes("Zdenek") && drawn.includes("Matoušek ml."), drawn.join(" | "));
});

const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));

test("a deploy gives every script the same version, so old and new ones never mix", () => {
  const root = mkdtempSync(join(tmpdir(), "h2h-scripts-"));
  try {
    mkdirSync(join(root, "js"));
    cpSync(join(PUBLIC, "js"), join(root, "js"), { recursive: true });
    readdirSync(PUBLIC).filter((name) => name.endsWith(".html"))
      .forEach((name) => cpSync(join(PUBLIC, name), join(root, name)));
    const read = () => [...readdirSync(join(root, "js")).map((name) => join("js", name)),
      ...readdirSync(root).filter((name) => name.endsWith(".html"))]
      .map((name) => [name, readFileSync(join(root, name), "utf8")]);

    const version = versionScripts(root);
    let urls = 0;
    read().forEach(([name, text]) => {
      // Every quoted script address in a page or an import, however it is written.
      const addresses = text.match(/(?:src=|href=|\bfrom\s*|\bimport\s*\(?\s*)["'][^"']*\.js(?!on)[^"']*["']/g) || [];
      addresses.forEach((address) => assert.ok(address.includes(`.js?v=${version}`), `${name}: ${address}`));
      urls += addresses.length;
    });
    assert.ok(urls > 200, `only ${urls} script addresses found`);

    // Running it again changes nothing; changing any script changes the version of all.
    const once = read();
    assert.equal(versionScripts(root), version);
    assert.deepEqual(read(), once);
    writeFileSync(join(root, "js", "dom.js"), `${readFileSync(join(root, "js", "dom.js"), "utf8")}\n`);
    assert.notEqual(versionScripts(root), version);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the deploy versions the scripts before it checks and uploads the site", () => {
  const workflow = readFileSync(new URL("../.github/workflows/build.yml", import.meta.url), "utf8");
  const at = (command) => {
    const index = workflow.indexOf(command);
    assert.ok(index > 0, `build.yml does not run: ${command}`);
    return index;
  };
  const versioned = at("node scripts/version-scripts.mjs");
  assert.ok(at("python scripts/build_h2h.py") < versioned);
  assert.ok(versioned < at("npm run smoke"));
  assert.ok(at("npm run interactions") < at("pages deploy public"));
});

test("scripts shared with the Pages Functions import nothing", () => {
  // Wrangler bundles these after the deploy step has added ?v= to every import.
  const functions = ["index.js", "tournament.js", "wrapped.js", "h2h/[[path]].js"];
  const shared = new Set(functions.flatMap((name) =>
    [...readFileSync(new URL(`../functions/${name}`, import.meta.url), "utf8")
      .matchAll(/from "[./]+\/public\/js\/([\w-]+\.js)"/g)].map((match) => match[1])));
  assert.ok(shared.size >= 3);
  shared.forEach((name) => {
    assert.doesNotMatch(readFileSync(join(PUBLIC, "js", name), "utf8"), /^import /m, name);
  });
});
