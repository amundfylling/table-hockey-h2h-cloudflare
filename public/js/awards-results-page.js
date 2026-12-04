// Puck Awards results (awards-results.html), for the federation only. The password is the
// Pages secret AWARDS_ADMIN_TOKEN; it is kept in this tab's session storage and sent to
// /api/awards/results, which does the checking.
import { initChrome } from "./chrome.js";
import { YEAR } from "./awards-config.js";

const KEY = "puckAwardsAdmin";
const $ = (id) => document.getElementById(id);

function session(key, value) {
  try {
    if (value === undefined) return sessionStorage.getItem(key);
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Blocked storage: the password is asked again on reload.
  }
  return null;
}

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
}

async function call(token, format = "") {
  const response = await fetch(`/api/awards/results?year=${YEAR}${format ? `&format=${format}` : ""}`, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Feil ${response.status}`);
  }
  return response;
}

function render(data) {
  const cats = $("r-cats");
  cats.replaceChildren();
  let total = 0;
  for (const category of data.categories) {
    const card = node("section", "aw-card");
    const count = category.nominees.reduce((sum, n) => sum + n.count, 0);
    total += count;
    const head = node("div", "aw-card-titles");
    head.append(node("h2", "aw-card-name", category.name));
    head.append(node("p", "aw-count", `${count} nominasjoner · ${category.nominees.length} kandidater`));
    card.append(head);
    const list = node("ol");
    for (const nominee of category.nominees) {
      const item = node("li");
      item.append(node("span", "aw-r-name", nominee.name), node("span", "aw-r-n", String(nominee.count)));
      if (nominee.other_spellings.length || nominee.reasons.length) {
        const more = node("p", "aw-r-more");
        if (nominee.other_spellings.length) more.append(`Også skrevet: ${nominee.other_spellings.join(", ")}`);
        for (const reason of nominee.reasons) more.append(node("q", null, reason));
        item.append(more);
      }
      list.append(item);
    }
    if (!category.nominees.length) list.append(node("li", "aw-r-more", "Ingen nominasjoner ennå."));
    card.append(list);
    cats.append(card);
  }
  $("r-summary").textContent = `${data.submissions} innsendte skjema, ${total} nominasjoner.`;
  $("r-out").hidden = false;
  $("r-login").hidden = true;
}

async function show(token) {
  $("r-error").hidden = true;
  try {
    const response = await call(token);
    session(KEY, token);
    render(await response.json());
  } catch (error) {
    session(KEY, null);
    $("r-error").textContent = error.message;
    $("r-error").hidden = false;
    $("r-login").hidden = false;
  }
}

initChrome();
$("r-year").textContent = String(YEAR);
$("r-login").addEventListener("submit", (event) => {
  event.preventDefault();
  show($("r-token").value.trim());
});
$("r-logout").addEventListener("click", () => {
  session(KEY, null);
  $("r-out").hidden = true;
  $("r-login").hidden = false;
  $("r-token").value = "";
});
$("r-csv").addEventListener("click", async () => {
  try {
    const blob = await (await call(session(KEY) || "", "csv")).blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `puck-awards-${YEAR}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch (error) {
    $("r-error").textContent = error.message;
    $("r-error").hidden = false;
  }
});
const saved = session(KEY);
if (saved) show(saved);
