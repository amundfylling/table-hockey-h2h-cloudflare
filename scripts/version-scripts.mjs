// Gives every script URL on the site one shared version, just before a deploy.
//
//   node scripts/version-scripts.mjs            rewrites ./public in place (CI only)
//   node scripts/version-scripts.mjs some/dir   rewrites another copy of the site
//
// Browsers keep a script for 4 hours (Cloudflare's browser cache overrides the no-cache in
// _headers). Without this, someone who came back soon after a deploy could load the new main.js
// next to an old insights.js that lacks a function it imports, which leaves a blank page. The
// version is a hash of all scripts, so any change to one gives all of them new URLs, and a deploy
// that only brings new data keeps the cached ones.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// src="js/main.js?v=…" and href="/js/dom.js" in the pages; from "./dom.js" in the modules.
const PAGE_URL = /((?:src|href)="\/?js\/[\w-]+\.js)(?:\?v=[^"]*)?"/g;
const IMPORT_URL = /((?:from|import) "\.\/[\w-]+\.js)(?:\?v=[^"]*)?"/g;

export function versionScripts(root) {
  const read = (dir, extension) => readdirSync(dir)
    .filter((name) => name.endsWith(extension))
    .sort()
    .map((name) => ({ name, path: join(dir, name), text: readFileSync(join(dir, name), "utf8") }));
  const scripts = read(join(root, "js"), ".js");
  const pages = read(root, ".html");

  const hash = createHash("sha256");
  // Hashed without their versions, so a second run gives the same answer.
  scripts.forEach(({ name, text }) => {
    hash.update(name).update(text.replace(IMPORT_URL, '$1"'));
  });
  const version = hash.digest("hex").slice(0, 10);

  const rewrite = (files, pattern) => files.forEach(({ path, text }) => {
    const next = text.replace(pattern, `$1?v=${version}"`);
    if (next !== text) writeFileSync(path, next);
  });
  rewrite(scripts, IMPORT_URL);
  rewrite(pages, PAGE_URL);
  return version;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] || fileURLToPath(new URL("../public", import.meta.url));
  console.log(`Script version: ${versionScripts(root)}`);
}
