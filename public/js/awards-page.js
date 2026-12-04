// Puck Awards nomination form (awards.html). One card per puck from awards-config.js; the
// counts come from /api/awards and the nominations are posted there. Nothing on this page
// shows who has been nominated.
import { initChrome } from "./chrome.js";
import { CATEGORIES, NAME_MAX, REASON_MAX, YEAR, nomineeKey } from "./awards-config.js";
import { HISTORY, lastWinner } from "./awards-history.js";

const VOTER_KEY = "puckAwardsVoter";
const DRAFT_KEY = `puckAwardsDraft${YEAR}`;
const numberFormat = new Intl.NumberFormat("nb-NO");

const $ = (id) => document.getElementById(id);
const form = $("aw-form");
const cardsList = $("aw-cards");
const submit = $("aw-submit");
const errorBox = $("aw-error");
const notice = $("aw-notice");
const done = $("aw-done");

let status = { open: true, ready: true };
// Norwegian players on the site by normalised name, so past winners link to their pages.
const playerIds = new Map();
let sending = false;

function storageGet(store, key) {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
}

function storageSet(store, key, value) {
  try {
    if (value == null) window[store].removeItem(key);
    else window[store].setItem(key, value);
  } catch {
    // Private windows and blocked storage: the form works without it.
  }
}

function voterId() {
  let id = storageGet("localStorage", VOTER_KEY);
  if (!id || !/^[a-z0-9-]{8,64}$/i.test(id)) {
    id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    storageSet("localStorage", VOTER_KEY, id);
  }
  return id;
}

function node(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "text") el.textContent = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.filter(Boolean));
  return el;
}

function medallion(index) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("class", "aw-medal");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    '<circle class="aw-medal-face" cx="24" cy="24" r="21"/>' +
    '<circle class="aw-medal-ring" cx="24" cy="24" r="16.5"/>' +
    `<text class="aw-medal-num" x="24" y="30.5" text-anchor="middle">${String(index + 1).padStart(2, "0")}</text>` +
    '<path class="aw-medal-check" d="M16 24.5l5.5 5.5L32.5 19"/>';
  return svg;
}

// A winner's name, linked to the player's page when the whole name is a player on the site.
function winnerNode(name) {
  const id = playerIds.get(nomineeKey(name));
  return id ? node("a", { href: `./?p1=${id}`, "data-winner": name, text: name }) : node("span", { "data-winner": name, text: name });
}

function lastWinnerLine(puckName) {
  const last = lastWinner(puckName);
  if (!last) return null;
  const line = node("p", { class: "aw-last" });
  line.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4"/>' +
    '<path d="M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4"/><path d="M8.5 20h7"/></svg>';
  line.append(node("span", { text: "Sist vunnet av " }), winnerNode(last.winner), node("span", { class: "aw-last-year", text: ` · ${last.year}` }));
  return line;
}

// Hall of fame: one chip per year, and that year's pucks below.
function buildHistory() {
  const years = $("aw-hof-years");
  const panel = $("aw-hof-panel");
  const select = (year) => {
    for (const chip of years.children) {
      const on = Number(chip.dataset.year) === year;
      chip.setAttribute("aria-pressed", on ? "true" : "false");
    }
    const entry = HISTORY.find((h) => h.year === year);
    panel.replaceChildren(
      ...entry.awards.map(([puck, winner]) =>
        node(
          "li",
          { class: "aw-plate" },
          node("span", { class: "aw-plate-puck", text: puck }),
          node("span", { class: "aw-plate-name" }, winnerNode(winner)),
        ),
      ),
    );
    panel.dataset.year = String(year);
  };
  for (const { year } of HISTORY) {
    const chip = node("button", { type: "button", class: "aw-year-chip", "data-year": year, "aria-pressed": "false", text: String(year) });
    chip.addEventListener("click", () => select(year));
    years.append(chip);
  }
  select(HISTORY[0].year);
}

// Past winners become links once the player list has loaded.
function linkWinners() {
  for (const span of document.querySelectorAll("span[data-winner]")) {
    const name = span.dataset.winner;
    const id = playerIds.get(nomineeKey(name));
    if (id) span.replaceWith(node("a", { href: `./?p1=${id}`, "data-winner": name, text: name }));
  }
}

function buildCards() {
  CATEGORIES.forEach((category, index) => {
    const inputId = `aw-name-${category.id}`;
    const reasonId = `aw-reason-${category.id}`;
    const input = node("input", {
      id: inputId,
      name: category.id,
      type: "text",
      class: "aw-input",
      list: "aw-players",
      maxlength: NAME_MAX,
      autocomplete: "off",
      autocapitalize: "words",
      enterkeyhint: "next",
      placeholder: "Spiller, klubb eller noe helt annet",
    });
    const reason = node("textarea", {
      id: reasonId,
      class: "aw-reason",
      rows: 2,
      maxlength: REASON_MAX,
      placeholder: "Hva gjorde de? Gi juryen en god historie.",
    });
    const reasonWrap = node(
      "div",
      { class: "aw-reason-wrap", hidden: true },
      node("label", { for: reasonId, class: "aw-label", text: "Begrunnelse (valgfritt)" }),
      reason,
    );
    const reasonToggle = node("button", {
      type: "button",
      class: "aw-link",
      "aria-expanded": "false",
      "aria-controls": reasonId,
      text: "+ Legg til begrunnelse",
    });
    reasonToggle.addEventListener("click", () => {
      reasonWrap.hidden = false;
      reasonToggle.hidden = true;
      reasonToggle.setAttribute("aria-expanded", "true");
      reason.focus();
    });

    const card = node(
      "li",
      { class: "aw-card", id: `aw-card-${category.id}`, "data-id": category.id },
      node(
        "div",
        { class: "aw-card-head" },
        medallion(index),
        node(
          "div",
          { class: "aw-card-titles" },
          node("h2", { class: "aw-card-name", text: category.name }),
          node(
            "p",
            { class: "aw-count", id: `aw-count-${category.id}` },
            node("span", { class: "aw-count-num", text: "–" }),
            node("span", { class: "aw-count-label", text: " nominasjoner" }),
          ),
        ),
        category.badge ? node("span", { class: "aw-badge", text: category.badge }) : null,
      ),
      node("p", { class: "aw-blurb", text: category.blurb }),
      lastWinnerLine(category.name),
      node(
        "div",
        { class: "aw-field" },
        node("label", { for: inputId, class: "aw-label", text: "Din kandidat" }),
        input,
      ),
      reasonToggle,
      reasonWrap,
    );
    input.addEventListener("input", () => update(card));
    // Enter moves on to the next puck instead of sending the form half-filled.
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      const next = CATEGORIES[index + 1];
      if (next) $(`aw-name-${next.id}`).focus();
      else submit.focus();
    });
    reason.addEventListener("input", saveDraft);
    cardsList.append(card);
  });

  const dots = $("aw-dots");
  CATEGORIES.forEach((category) => dots.append(node("i", { "data-id": category.id })));
}

function readForm() {
  const nominations = {};
  for (const category of CATEGORIES) {
    const name = $(`aw-name-${category.id}`).value.trim();
    const reason = $(`aw-reason-${category.id}`).value.trim();
    if (name) nominations[category.id] = { name, reason };
  }
  return nominations;
}

function saveDraft() {
  const nominations = readForm();
  storageSet("sessionStorage", DRAFT_KEY, Object.keys(nominations).length ? JSON.stringify(nominations) : null);
}

function restoreDraft() {
  let draft;
  try {
    draft = JSON.parse(storageGet("sessionStorage", DRAFT_KEY) || "null");
  } catch {
    draft = null;
  }
  if (!draft) return;
  for (const category of CATEGORIES) {
    const entry = draft[category.id];
    if (!entry) continue;
    $(`aw-name-${category.id}`).value = String(entry.name || "").slice(0, NAME_MAX);
    if (entry.reason) {
      $(`aw-reason-${category.id}`).value = String(entry.reason).slice(0, REASON_MAX);
      const card = $(`aw-card-${category.id}`);
      card.querySelector(".aw-reason-wrap").hidden = false;
      card.querySelector(".aw-link").hidden = true;
    }
  }
}

function update(changedCard) {
  const filled = CATEGORIES.filter((c) => $(`aw-name-${c.id}`).value.trim());
  for (const category of CATEGORIES) {
    const isFilled = filled.includes(category);
    const card = $(`aw-card-${category.id}`);
    const wasFilled = card.classList.contains("is-filled");
    card.classList.toggle("is-filled", isFilled);
    if (isFilled && !wasFilled && card === changedCard) {
      card.classList.remove("just-filled");
      void card.offsetWidth;
      card.classList.add("just-filled");
    }
    document.querySelector(`#aw-dots i[data-id="${category.id}"]`)?.classList.toggle("on", isFilled);
  }
  const n = filled.length;
  $("aw-progress-text").textContent =
    n === 0 ? `0 av ${CATEGORIES.length} fylt ut` : n === CATEGORIES.length ? "Alle seks fylt ut!" : `${n} av ${CATEGORIES.length} fylt ut`;
  submit.disabled = n === 0 || sending || !status.open || !status.ready;
  errorBox.hidden = true;
  if (changedCard) saveDraft();
}

function animateNumber(el, value) {
  const target = Number(value) || 0;
  const from = Number(el.dataset.value || 0);
  el.dataset.value = String(target);
  if (from === target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.textContent = numberFormat.format(target);
    return;
  }
  const start = performance.now();
  const duration = 700;
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = numberFormat.format(Math.round(from + (target - from) * eased));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function showCounts(data) {
  const categories = data.categories || {};
  let total = 0;
  for (const category of CATEGORIES) {
    const counts = categories[category.id] || { nominations: 0, nominees: 0 };
    total += counts.nominations;
    const box = $(`aw-count-${category.id}`);
    animateNumber(box.querySelector(".aw-count-num"), counts.nominations);
    const label = counts.nominations === 1 ? " nominasjon" : " nominasjoner";
    const nominees =
      counts.nominations > 0
        ? ` · ${numberFormat.format(counts.nominees)} ${counts.nominees === 1 ? "kandidat" : "kandidater"}`
        : "";
    box.querySelector(".aw-count-label").textContent = label + nominees;
  }
  animateNumber($("aw-total-noms"), total);
  animateNumber($("aw-total-subs"), data.submissions || 0);
}

function showNotice(text) {
  notice.textContent = text;
  notice.hidden = !text;
}

async function loadStatus() {
  try {
    const response = await fetch("/api/awards", { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    status = { open: data.open !== false, ready: data.ready !== false, token: data.token };
    if (!status.ready) showNotice("Nominasjonene åpner snart. Kom tilbake litt senere!");
    else if (!status.open) showNotice("Nominasjonene er stengt. Vi ses på banketten!");
    if (status.ready) showCounts(data);
  } catch {
    // Counts are a bonus; the form can still be sent and will report its own error.
  }
  update();
}

// Norwegian players as suggestions, most recently active first. Anything else can be typed.
async function loadPlayers() {
  try {
    const response = await fetch("data/leaderboard.json");
    if (!response.ok) return;
    const data = await response.json();
    const fields = data.fields || [];
    const nameAt = fields.indexOf("name");
    const nationAt = fields.indexOf("nation");
    const lastAt = fields.indexOf("last_played");
    const idAt = fields.indexOf("id");
    const norwegians = (data.players || []).filter((p) => p[nationAt] === "Norway");
    for (const p of norwegians) {
      const key = nomineeKey(p[nameAt]);
      // Two players with one name: link neither.
      playerIds.set(key, playerIds.has(key) ? null : p[idAt]);
    }
    linkWinners();
    const names = norwegians
      .sort((a, b) => String(b[lastAt] || "").localeCompare(String(a[lastAt] || "")))
      .map((p) => p[nameAt]);
    const list = $("aw-players");
    for (const name of new Set(names)) list.append(node("option", { value: name }));
  } catch {
    // Suggestions are optional.
  }
}

function resetForm() {
  form.reset();
  for (const category of CATEGORIES) {
    const card = $(`aw-card-${category.id}`);
    card.querySelector(".aw-reason-wrap").hidden = true;
    card.querySelector(".aw-link").hidden = false;
    card.classList.remove("just-filled");
  }
  storageSet("sessionStorage", DRAFT_KEY, null);
  update();
}

async function send(event) {
  event.preventDefault();
  if (sending) return;
  const nominations = readForm();
  if (!Object.keys(nominations).length) return;
  sending = true;
  submit.disabled = true;
  submit.classList.add("is-sending");
  errorBox.hidden = true;
  try {
    // The send needs the token the page got on load; fetch it now if that load failed.
    if (!status.token) await loadStatus();
    const response = await fetch("/api/awards", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        nominations,
        voter: voterId(),
        website: $("aw-website").value,
        token: status.token || "",
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) throw new Error(data.error || "Noe gikk galt. Prøv igjen om litt.");
    resetForm();
    form.hidden = true;
    done.hidden = false;
    done.classList.remove("play");
    void done.offsetWidth;
    done.classList.add("play");
    done.focus({ preventScroll: true });
    document.querySelector(".aw-body").scrollIntoView({ behavior: "smooth", block: "start" });
    showCounts(data);
  } catch (error) {
    errorBox.textContent =
      error instanceof TypeError ? "Fikk ikke kontakt. Sjekk nettet og prøv igjen." : error.message;
    errorBox.hidden = false;
  } finally {
    sending = false;
    submit.classList.remove("is-sending");
    update();
  }
}

initChrome();
$("aw-year").textContent = String(YEAR);
buildCards();
buildHistory();
restoreDraft();
update();
form.addEventListener("submit", send);
$("aw-again").addEventListener("click", () => {
  done.hidden = true;
  form.hidden = false;
  $(`aw-name-${CATEGORIES[0].id}`).focus();
});
loadStatus();
loadPlayers();
