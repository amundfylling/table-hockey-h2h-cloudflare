import { fetchJson, loadPlayerIndex, loadPlayerStats } from "./data.js";
import { getAliasGroup, getPlayerById } from "./players.js";
import { setupTypeahead } from "./typeahead.js";
import { getUrlSelection } from "./url-state.js";
import { formatDate } from "./utils.js";
import { wrappedSeason } from "./wrapped.js";
import { drawPoster, posterFonts } from "./wrapped-art.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

function showPosters(data, name, updated) {
  const buttons = [];
  const formats = ["post", "story"];
  const canvas = document.createElement("canvas");
  const poster = $("poster");
  let index = Math.max(0, data.cards.findIndex((card) => card.id === params.get("poster")));
  let story = params.get("format") === "story";
  let file, imageUrl, generation = 0;
  const canCopy = navigator.clipboard?.write && window.ClipboardItem;
  const note = (message) => { $("note").textContent = message || updated; };

  // Prepare a real PNG before the next tap so iOS can open the share sheet immediately.
  function select(next) {
    const token = ++generation;
    index = (next + buttons.length) % buttons.length;
    const card = data.cards[index];
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    formats.forEach((id) => $(id).setAttribute("aria-pressed", String(story === (id === "story"))));
    const url = new URL(location.href);
    url.searchParams.set("poster", card.id);
    if (story) url.searchParams.set("format", "story");
    else url.searchParams.delete("format");
    history.replaceState(null, "", url);
    document.body.style.setProperty("--highlight", index === 2 || index === 3 ? "var(--a)" : "var(--b)");
    $("caption").textContent = card.caption;
    $("save").removeAttribute("href");
    $("share").disabled = $("copy").disabled = true;
    note();
    drawPoster(canvas, data, name, index, story);
    canvas.toBlob((blob) => {
      if (token !== generation) return;
      if (!blob) {
        if (!imageUrl) {
          $("message").textContent = "Could not create the image. Refresh the page to try again.";
          $("picker").hidden = false;
        } else {
          poster.removeAttribute("src");
          poster.alt = card.caption;
          note("Could not create the image. Try another format.");
        }
        return;
      }
      const base = name.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-");
      const filename = `${base}-2026-${card.id}-${story ? "story" : "post"}.png`;
      file = new File([blob], filename, { type: "image/png" });
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      imageUrl = URL.createObjectURL(blob);
      poster.alt = `${name} · 2026 Wrapped. ${card.caption}. ${card.detail}`;
      poster.src = imageUrl;
      $("save").href = imageUrl;
      $("save").download = filename;
      try {
        $("share").hidden = !(navigator.share && navigator.canShare?.({ files: [file] }));
      } catch {
        $("share").hidden = true;
      }
      $("save").querySelector("span").textContent = $("share").hidden ? "Save poster" : "Save";
      $("copy").hidden = !canCopy;
      $("share").disabled = $("copy").disabled = false;
      $("intro").hidden = true;
      $("studio").hidden = false;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        poster.animate([{ transform: "translateY(6px) scale(.98)" }, { transform: "none" }],
          { duration: 190, easing: "ease-out" });
      }
    }, "image/png");
  }

  data.cards.forEach(({ label }, i) => {
    const button = document.createElement("button");
    const thumbnail = document.createElement("canvas");
    thumbnail.setAttribute("aria-hidden", "true");
    drawPoster(thumbnail, data, name, i, false, 164);
    button.type = "button";
    button.append(thumbnail, label);
    button.onclick = () => select(i);
    buttons.push(button);
    $("posters").append(button);
  });
  $("prev").onclick = () => select(index - 1);
  $("next").onclick = () => select(index + 1);
  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "ArrowLeft") select(index - 1);
    if (event.key === "ArrowRight") select(index + 1);
  });
  let start;
  poster.onpointerdown = (event) => {
    if (!event.isPrimary) return;
    start = event.clientX;
    poster.setPointerCapture(event.pointerId);
  };
  poster.onpointerup = (event) => {
    if (!event.isPrimary) return;
    const dx = event.clientX - start;
    if (Math.abs(dx) > 40) select(index - Math.sign(dx));
  };
  for (const id of formats) $(id).onclick = () => {
    story = id === "story";
    select(index);
  };
  $("share").onclick = async () => {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (error.name !== "AbortError") note("Sharing unavailable. Save the poster and share it from Photos.");
    }
  };
  $("copy").onclick = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": file })]);
      note("Image copied. Paste it into your post or chat.");
    } catch {
      note("Copying blocked. Save the poster instead.");
    }
  };
  async function copyText(text, success, prompt) {
    try {
      await navigator.clipboard.writeText(text);
      note(success);
    } catch {
      window.prompt(prompt, text);
    }
  }
  $("link").onclick = () => copyText(location.href, "Poster link copied.", "Copy this poster link");
  $("copy-caption").onclick = () => copyText([
    `${name} · 2026 Wrapped`, data.cards[index].caption, "",
    `Find your year in table hockey → ${location.href}`, "#TableHockeyWrapped",
  ].join("\n"), "Caption copied. Paste it alongside the poster.", "Copy this caption");
  select(index);
}

async function init() {
  await loadPlayerIndex();
  setupTypeahead($("player-a"), $("player-a-list"), {
    onPick({ id, ids }) {
      const query = new URLSearchParams({ p1: id });
      if (ids?.length > 1) query.set("p1g", ids.join(","));
      location.href = `${location.pathname}?${query}`;
    },
  });
  const selection = getUrlSelection();
  if (!selection) {
    $("message").textContent = params.has("p1") ? "Player not found. Try another name."
      : "Your year in table hockey, in five posters. Pick a favourite to share.";
    $("picker").hidden = false;
    return;
  }
  const { p1, p1Ids } = selection;
  const profile = `./?p1=${p1}${p1Ids.length > 1 ? `&p1g=${p1Ids.join(",")}` : ""}`;
  const { name } = getPlayerById(p1);
  document.title = `${name} · 2026 Wrapped · Table Hockey H2H`;
  $("profile").href = $("career").href = profile;
  $("profile").textContent = `${name} ↗`;
  $("welcome").textContent = name;
  $("message").textContent = "Making your 2026 posters…";
  const metadata = fetchJson("data/meta.json", 4000).catch(() => null);
  const { matches } = await loadPlayerStats(p1, null, p1Ids);
  // Honour an earlier shared day poster even if the player has since built a streak.
  const data = wrappedSeason(matches, (id) => getAliasGroup(id)[0],
    (id) => getPlayerById(id)?.name, params.get("poster") === "day");
  if (!data) {
    $("message").textContent = matches.length ? "No games recorded in 2026. Explore the full career or find another player."
      : "No results available for this player.";
    $("picker").hidden = $("career").hidden = false;
    return;
  }
  const sample = name + data.top.map((r) => r.name).join("") + "2026";
  await Promise.allSettled(posterFonts.map((font) => document.fonts.load(font, sample)));
  const day = (await metadata)?.generated_at?.slice(0, 10);
  $("find").hidden = false;
  showPosters(data, name, day ? `Results updated ${formatDate(day)}` : "Recorded 2026 games");
}

init().catch((error) => {
  console.error(error);
  $("message").textContent = "Could not load results. Refresh the page to try again.";
  $("career").href = "./?home";
  $("career").textContent = "Back to Table Hockey H2H";
  $("career").hidden = false;
});
