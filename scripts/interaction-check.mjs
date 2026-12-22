// Interaction check of the built site: clicks and key presses that once did the wrong thing.
// Each check below is a bug that visitors could hit, so none of them can quietly come back.
// Wording and data bugs are covered by the Node tests (tests-js/regressions.test.mjs).
//
//   node scripts/interaction-check.mjs           serves ./public (after the data build)
//   SMOKE_BASE_URL=http://localhost:8000 node scripts/interaction-check.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { splitName } from "../public/js/names.js";
import { serve } from "./static-server.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const PUBLIC_DIR = fileURLToPath(new URL("../public/", import.meta.url));
const TIMEOUT = 15_000;
const DESKTOP = { viewport: { width: 1280, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const readJson = (path) => JSON.parse(readFileSync(new URL(`../public/data/${path}`, import.meta.url), "utf8"));

function pickData() {
  // The most-played pair has hundreds of games, playoffs and tournaments to click through.
  const { p1, p2 } = readJson("rivalries.json").most_played[0];
  const list = readJson("tournament-list.json");
  const row = list.tournaments.find((t) => t[list.fields.indexOf("country")]
    && t[list.fields.indexOf("date")]);
  const field = (name) => row[list.fields.indexOf(name)];
  const perYear = new Map();
  list.tournaments.forEach((t) => {
    const year = String(t[list.fields.indexOf("date")] || "").slice(0, 4);
    perYear.set(year, (perYear.get(year) || 0) + 1);
  });
  return {
    p1,
    p2,
    player: `./?p1=${p1.id}`,
    matchup: `./?p1=${p1.id}&p2=${p2.id}`,
    // A year whose tournaments fill two pages of 100, so one "Show more" shows the rest.
    twoPageYear: [...perYear].find(([year, count]) => year && count > 100 && count <= 200)[0],
    tournament: { id: field("id"), country: field("country"), year: field("date").slice(0, 4) },
  };
}

const search = (page) => new URL(page.url()).searchParams;
const focused = (page) => page.evaluate(() => {
  const node = document.activeElement;
  return node === document.body ? "nothing" : `${node.tagName.toLowerCase()} ${node.id || node.className} ${node.textContent.trim().slice(0, 40)}`;
});
// Every word a visitor can read or hear on the page, tooltips and accessible names included.
const wording = (page) => page.evaluate(() => {
  const main = document.getElementById("main");
  const attributes = ["title", "aria-label"].flatMap((name) =>
    [...main.querySelectorAll(`[${name}]`)].map((node) => node.getAttribute(name)));
  const hidden = [...main.querySelectorAll("svg title")].map((node) => node.textContent);
  return [main.innerText, ...attributes, ...hidden].join("\n");
});
const results = (page) => page.locator("#matches-section").waitFor();

async function press(page, locator, key = "Enter") {
  await locator.focus();
  await page.keyboard.press(key);
}

const CHECKS = {
  "players who share a surname are told apart in every section": async ({ open, data }) => {
    const [, surname] = splitName(data.p1.name);
    const twin = `Test ${surname}`;
    const page = await open(data.matchup, async (fresh) => {
      const players = readJson("players.json");
      players.find((player) => Number(player.id) === data.p2.id).name = twin;
      await fresh.route("**/data/players.json", (route) => route.fulfill({ json: players }));
    });
    await results(page);
    await page.locator("#matches-body .expand-btn").first().click();
    const text = (await wording(page)).replaceAll(data.p1.name, "").replaceAll(twin, "");
    const unclear = text.split("\n").filter((line) => line.includes(surname));
    assert.deepEqual(unclear, []);
  },

  "one game is never called 1 games": async ({ open, data }) => {
    const { opponents } = readJson(`h2h/${data.p1.id}.json`);
    const [once] = Object.entries(opponents).find(([, { matches }]) => matches.length === 1);
    const matchup = await open(`${data.player}&p2=${once}`);
    // The same game as a whole career, for the wording of player pages.
    const career = await open(data.player, async (fresh) => {
      const file = readJson(`h2h/${data.p1.id}.json`);
      file.opponents = { [once]: file.opponents[once] };
      await fresh.route(`**/data/h2h/${data.p1.id}.json`, (route) => route.fulfill({ json: file }));
    });
    for (const page of [matchup, career]) {
      await results(page);
      assert.deepEqual((await wording(page)).match(/.*(?<![\w–.,#-])1 (games|opponents|wins|tournaments|draws|events)\b.*/g), null);
    }
  },

  "the skip link stays on the view and its settings": async ({ open, data }) => {
    const page = await open(data.matchup);
    await results(page);
    await page.locator('.tab[data-stage="round-robin"]').click();
    const label = page.locator("#page-info");
    await page.locator("#next-page").click();
    const before = await label.textContent();
    await press(page, page.locator(".skip-link"));
    await page.waitForFunction(() => window.location.hash === "#main");
    await page.waitForTimeout(300);
    assert.equal(await label.textContent(), before);
    assert.equal(search(page).get("stage"), "round-robin");
    // Back returns to the same view without the anchor, then on to whatever came before it.
    await page.goBack();
    await page.waitForTimeout(300);
    assert.equal(await label.textContent(), before);
  },

  "Compare in the opponents table opens the matchup at the top": async ({ open, data }) => {
    const page = await open(data.player);
    const compare = page.locator("#top-opponents-body .opp-compare").nth(3);
    await compare.scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(() => window.scrollY) > 300);
    await compare.click();
    await page.waitForURL((url) => url.searchParams.has("p2"));
    await results(page);
    assert.equal(await page.evaluate(() => window.scrollY), 0);
  },

  "Try again keeps the filters of a shared link": async ({ open, data }) => {
    const filters = "&stage=playoff&playoffMode=games&yearFrom=2010&ot=true";
    let failing = true;
    const page = await open(data.matchup + filters, async (fresh) => {
      await fresh.route("**/data/h2h/*.json", (route) => failing
        ? route.fulfill({ status: 503, body: "" })
        : route.continue());
    });
    await page.locator("#retry-btn").waitFor();
    failing = false;
    await page.locator("#retry-btn").click();
    await results(page);
    const params = search(page);
    assert.deepEqual(["stage", "playoffMode", "yearFrom", "ot"].map((key) => params.get(key)),
      ["playoff", "games", "2010", "true"]);
    assert.notEqual(await focused(page), "nothing");
  },

  "picking another first player drops the old matchup from the address": async ({ open, data }) => {
    const page = await open(data.matchup);
    await results(page);
    await page.locator("#header-search").click();
    await page.locator("#player-a").focus();
    await page.locator("#player-a-list [role=option]").first().click();
    await page.locator("#matches-section").waitFor({ state: "hidden" });
    assert.equal(search(page).get("p2"), null);
    await page.reload({ waitUntil: "networkidle" });
    assert.ok(await page.locator("#matches-section").isHidden(), "reload brought the old matchup back");
  },

  "a career without playoff games says so about the player": async ({ open, data }) => {
    const page = await open(data.player, async (fresh) => {
      await fresh.route(`**/data/h2h/${data.p1.id}.json`, async (route) => {
        const file = readJson(`h2h/${data.p1.id}.json`);
        Object.values(file.opponents).forEach((opponent) => {
          opponent.matches = opponent.matches.filter((match) => match.stage_type === "round-robin");
        });
        await route.fulfill({ json: file });
      });
    });
    await results(page);
    await page.locator('.tab[data-stage="playoff"]').click();
    assert.equal(await page.locator("#filter-empty-copy").textContent(),
      "This player has no games in the selected stage.");
    await press(page, page.locator("#clear-filters-btn"));
    await results(page);
    assert.notEqual(await focused(page), "nothing");
  },

  "expanding lists by keyboard keeps the focus": async ({ open, data }) => {
    const matchup = await open(data.matchup);
    await results(matchup);
    const row = matchup.locator("#tournaments .trow").nth(1);
    const name = await row.locator(".tname").textContent();
    await press(matchup, row);
    assert.equal(await row.getAttribute("aria-expanded"), "true");
    assert.ok((await matchup.evaluate(() => document.activeElement.textContent)).includes(name));
    await press(matchup, matchup.locator("#tournaments .tfoot"));
    assert.match(await focused(matchup), /Show fewer/);

    const player = await open(data.player);
    await results(player);
    await press(player, player.locator("#opponents-count button"));
    assert.match(await focused(player), /Show fewer/);

    const home = await open("./?home");
    await press(home, home.locator("#rivalries-list .tfoot"));
    assert.match(await focused(home), /Show fewer/);
    await press(home, home.locator("#players-list .tfoot"));
    assert.match(await focused(home), /Show fewer/);
  },

  "copying the link keeps the focus on the button": async ({ open, data }) => {
    const page = await open(data.matchup);
    await results(page);
    await press(page, page.locator("#copy-link-btn"));
    await page.waitForTimeout(200);
    assert.match(await focused(page), /copy-link-btn/);
  },

  "closing the player search returns the focus to its button": async ({ open, data }) => {
    const page = await open(data.matchup);
    await results(page);
    for (const close of [() => page.keyboard.press("Escape"),
      () => press(page, page.locator("#finder-close"))]) {
      await page.locator("#header-search").click();
      await page.waitForFunction(() => document.activeElement?.id === "player-a");
      await close();
      await page.locator("#finder-close").waitFor({ state: "hidden" });
      assert.match(await focused(page), /header-search/);
    }
    await page.locator("#header-search").click();
    await press(page, page.locator('[data-clear="a"]'));
    assert.match(await focused(page), /player-a/);
  },

  "Escape closes the phone menu on every page": async ({ open, data }) => {
    for (const path of ["./", "leaderboard.html", "tournaments.html", `tournament.html?id=${data.tournament.id}`,
      "ratings.html", "changelog.html", "guide.html", "404.html"]) {
      const page = await open(path);
      await page.locator("#menu-toggle").click();
      await page.locator("#mobile-menu a").first().focus();
      await page.keyboard.press("Escape");
      assert.ok(await page.locator("#mobile-menu").isHidden(), `the menu stays open on ${path}`);
      assert.match(await focused(page), /menu-toggle/, path);
      await page.close();
    }
  },

  "searching tournaments before the list has loaded keeps the shared filters": async ({ open, data }) => {
    const { country, year } = data.tournament;
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    const page = await open(`tournaments.html?country=${encodeURIComponent(country)}&year=${year}`,
      async (fresh) => {
        await fresh.route("**/data/tournament-list.json", async (route) => {
          await held;
          await route.continue();
        });
      }, "domcontentloaded");
    await page.waitForLoadState("load");
    await page.locator("#b-query").pressSequentially("a");
    await page.waitForURL((url) => url.searchParams.get("q") === "a");
    release();
    await page.locator("#b-rows tr").first().waitFor();
    assert.equal(search(page).get("country"), country);
    assert.equal(search(page).get("year"), year);
    assert.equal(await page.locator("#b-country").inputValue(), country);
    assert.equal(await page.locator("#b-year").inputValue(), year);
  },

  "a tournament that fails to load is not called missing": async ({ open, data }) => {
    const page = await open(`tournament.html?id=${data.tournament.id}`, async (fresh) => {
      await fresh.route("**/data/t/*.json", (route) => route.fulfill({ status: 503, body: "" }));
    });
    await page.locator("#t-error").waitFor();
    assert.equal(await page.locator("#t-title").textContent(), "The tournament could not be loaded");
  },

  "the last Show more moves the focus to the new rows": async ({ open, data }) => {
    const page = await open(`tournaments.html?year=${data.twoPageYear}`);
    const more = page.locator("#b-more");
    await more.waitFor();
    await press(page, more);
    assert.ok(await more.isHidden());
    assert.match(await focused(page), /^a /);
  },
};

// Contexts share nothing, so a few checks can run at the same time.
const AT_ONCE = 3;
const PHONE_CHECKS = new Set(["Escape closes the phone menu on every page"]);

async function main() {
  const data = pickData();
  const server = process.env.SMOKE_BASE_URL ? null : await serve(PUBLIC_DIR);
  const base = process.env.SMOKE_BASE_URL || `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const failed = [];
  const queue = Object.entries(CHECKS);
  const runChecks = async () => {
    while (queue.length) {
      const [name, check] = queue.shift();
      const context = await browser.newContext({
        ...(PHONE_CHECKS.has(name) ? PHONE : DESKTOP),
        reducedMotion: "reduce",
        permissions: ["clipboard-read", "clipboard-write"],
      });
      context.setDefaultTimeout(TIMEOUT);
      const open = async (path, prepare = null, waitUntil = "networkidle") => {
        const page = await context.newPage();
        await prepare?.(page);
        await page.goto(new URL(path, base).href, { waitUntil });
        return page;
      };
      try {
        await check({ open, data });
        console.log(`✓ ${name}`);
      } catch (error) {
        failed.push(name);
        console.log(`✗ ${name}\n    ${error.message.split("\n").slice(0, 6).join("\n    ")}`);
      } finally {
        await context.close();
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: AT_ONCE }, runChecks));
  } finally {
    await browser.close();
    server?.close();
  }
  if (failed.length) {
    console.log(`\n${failed.length} interaction check(s) failed.`);
    process.exit(1);
  }
  console.log("\nEvery interaction works.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
