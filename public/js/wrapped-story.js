import { drawScene } from "./wrapped-motion.js";

const $ = (id) => document.getElementById(id);
const count = (n, noun) => `${n.toLocaleString("en-US")} ${noun}${n === 1 ? "" : "s"}`;
const months = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// The audience first meets the field, then the rival they kept returning to.
// Keep the poster ID independent of the order in which the chapters play.
export function chapters(d) {
  const high = Math.max(...d.months);
  const month = months[d.months.indexOf(high)];
  const rival = d.top[0];
  const margin = rival.wins - rival.losses;
  const gap = count(Math.abs(margin), "win");
  const outcome = margin ? `you finished ${gap} ${margin > 0 ? "ahead" : "behind"}`
    : "you were level on wins";
  const teaser = rival.games >= 3 && d.opponents > 1
    ? ` One of them, ${count(rival.games, "time")}.` : "";
  const peak = d.cards[3].id;
  const pages = [
    {
      id: "season", lead: "You played", title: count(d.total, "game"),
      finding: `You won ${d.wins}, drew ${d.draws} and lost ${d.losses} across ${count(d.events, "tournament")}.`,
      detail: `${d.rate} win rate.`,
    },
    {
      id: "goals", lead: "You scored", title: count(d.goals, "goal"),
      finding: high ? `${count(high, "goal")} in ${month} alone. Your single-game high was ${d.high}.`
        : `Your season took you to ${count(d.events, "tournament")}.`,
    },
    {
      id: "opponents", lead: "Across the table", title: count(d.opponents, "opponent"),
      finding: d.rematches ? `You faced ${d.rematches} of them more than once.${teaser}`
        : "You played each opponent once.",
    },
    {
      id: "rivals", lead: rival.games > 1 ? "You kept meeting" : "You played against",
      title: rival.name,
      finding: rival.games > 1 ? `After ${count(rival.games, "game")}, ${outcome}.`
        : `You ${rival.wins ? "won" : rival.draws ? "drew" : "lost"} your only game together.`,
      detail: d.cards.find((card) => card.id === "rivals").detail,
    },
    peak === "streak" ? {
      id: peak, lead: "Your longest streak", title: `${d.streak} wins in a row`,
      finding: `${d.span}. You scored ${count(d.peakGoals, "goal")} during that run.`,
    } : {
      id: peak, lead: "Your busiest day", title: count(d.busiest, "game"), finding: d.span,
    },
  ];
  return pages.map((page) => ({
    ...page, poster: d.cards.findIndex((card) => card.id === page.id),
  }));
}

export function setupStory(data, name, selectPoster, initial) {
  const root = $("recap");
  const scene = $("scene");
  const canvas = $("art");
  const pages = chapters(data);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const duration = 7500;
  let page = -1, elapsed = 0, frame, last, held;
  let paused = false, settled = false;
  const steps = pages.map((item, i) => {
    const step = document.createElement("button");
    step.type = "button";
    step.setAttribute("aria-label", `${i + 1}. ${data.cards[item.poster].label}`);
    step.onclick = () => go(i);
    $("segments").append(step);
    return step;
  });

  function paint() {
    if (root.hidden) return;
    const intro = page === -1;
    if (!intro) {
      steps[page].style.setProperty("--progress", elapsed / duration);
    }
    // Stop redrawing the illustration once the reveal is complete. The time bar
    // keeps running. Manual navigation and reduced motion show the full result.
    const t = reduced.matches || settled ? 3 : elapsed / 1000;
    drawScene(canvas, data, pages[page]?.id || "intro", t);
    const enter = Math.max(0, 1 - t * 1.7) ** 3;
    $("headline").style.transform = `translateY(${enter * 28}px)`;
    $("headline").style.opacity = 1 - enter;
    const reveal = Math.max(0, Math.min(1, (t - 1.2) * 2));
    $("finding").style.opacity = reveal;
    $("finding").style.transform = `translateY(${(1 - reveal) * 12}px)`;
  }

  function tick(now) {
    const before = elapsed;
    elapsed += Math.max(0, now - last);
    last = now;
    if (page < 0 && elapsed >= 4500) return;
    if (page >= 0 && elapsed >= duration) return go(page + 1);
    if (page < 0 || (!settled && before < 2300)) paint();
    else steps[page].style.setProperty("--progress", elapsed / duration);
    frame = requestAnimationFrame(tick);
  }

  function schedule() {
    cancelAnimationFrame(frame);
    if (root.hidden || paused || held || document.hidden || (page < 0 && reduced.matches)) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function playState(value) {
    paused = value;
    if (paused && page >= 0) {
      settled = true;
      paint();
    }
    $("pause").setAttribute("aria-label", paused ? "Play" : "Pause");
    $("pause").querySelector("path").setAttribute("d", paused
      ? "M6 3v18l15-9z" : "M5 4h5v16H5zM14 4h5v16h-5z");
    schedule();
  }

  function gallery(poster, complete = false) {
    cancelAnimationFrame(frame);
    held = null;
    root.hidden = true;
    document.body.removeAttribute("data-recap");
    $("studio").hidden = false;
    $("watch").querySelector("span").textContent = complete ? "Replay Wrapped"
      : page >= 0 ? "Resume story" : "Play Wrapped";
    $("watch").onclick = () => {
      if (complete || page < 0) start();
      else {
        go(page, true);
        $("pause").focus({ preventScroll: true });
      }
    };
    selectPoster(poster);
    if (initial < 0 || page >= 0) $("watch").focus({ preventScroll: true });
  }

  function go(next, resume = false) {
    if (next >= pages.length) return gallery(0, true);
    const returningToIntro = page >= 0 && next < 0;
    page = Math.max(-1, next);
    if (!resume) {
      elapsed = 0;
      settled = page >= 0 && (paused || reduced.matches);
    }
    held = null;
    const chapter = pages[page];
    if (!$("studio").hidden) {
      const url = new URL(location.href);
      url.searchParams.delete("poster");
      url.searchParams.delete("format");
      history.replaceState(null, "", url);
    }
    $("studio").hidden = true;
    root.hidden = false;
    document.body.dataset.recap = chapter?.id || "intro";
    for (const id of ["segments", "playback", "transport"]) $(id).hidden = !chapter;
    $("launch").hidden = $("recap-find").hidden = Boolean(chapter);
    $("chapter-label").textContent = chapter?.lead || "2026 Wrapped";
    $("headline").textContent = chapter?.title || name;
    $("finding").textContent = chapter?.finding || "";
    $("announcement").textContent = chapter
      ? `${page + 1} of ${pages.length}. ${chapter.lead} ${chapter.title}. ${chapter.finding} ${chapter.detail || ""}`
      : "";
    $("forward").setAttribute("aria-label", page === pages.length - 1 ? "View all posters" : "Next chapter");
    steps.forEach((step, i) => {
      step.setAttribute("aria-current", i === page ? "step" : "false");
      step.style.setProperty("--progress", i < page ? 1 : 0);
    });
    if (!chapter) {
      playState(false);
      if (returningToIntro) $("start").focus();
    }
    paint();
    schedule();
  }

  function start() {
    playState(reduced.matches);
    go(0);
    $("pause").focus({ preventScroll: true });
  }

  $("start").onclick = start;
  $("skip").onclick = () => gallery(0);
  $("pause").onclick = () => playState(!paused);
  $("exit").onclick = $("get-poster").onclick = () => gallery(pages[page].poster);
  $("back").onclick = () => go(page - 1);
  $("forward").onclick = () => go(page + 1);
  scene.onpointerdown = (e) => {
    if (page < 0 || !e.isPrimary || e.button !== 0) return;
    held = { x: e.clientX, y: e.clientY, time: e.timeStamp };
    scene.setPointerCapture(e.pointerId);
    schedule();
  };
  scene.onpointerup = (e) => {
    if (!held || !e.isPrimary) return;
    const { x, y, time } = held;
    held = null;
    const dx = e.clientX - x;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - y)) go(page - Math.sign(dx));
    else if (e.timeStamp - time < 320 && Math.abs(e.clientY - y) < 18) {
      const rect = scene.getBoundingClientRect();
      go(page + (x < rect.left + rect.width * .35 ? -1 : 1));
    } else schedule();
  };
  scene.onlostpointercapture = () => {
    if (held) {
      held = null;
      schedule();
    }
  };
  document.addEventListener("keydown", (e) => {
    if (root.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape") gallery(pages[page]?.poster ?? 0);
    else if (e.key === "ArrowRight") page < 0 ? start() : go(page + 1);
    else if (page >= 0 && e.key === "ArrowLeft") go(page - 1);
    else if (e.code === "Space" && !e.target.closest("button, a")) {
      e.preventDefault();
      if (!e.repeat) page < 0 ? start() : playState(!paused);
    } else return;
    e.preventDefault();
  });
  document.addEventListener("visibilitychange", schedule);
  reduced.addEventListener("change", () => {
    if (!root.hidden) {
      playState(reduced.matches);
      paint();
    }
  });
  new ResizeObserver(() => {
    if (root.hidden) return;
    const size = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
    if (size > 0) {
      canvas.width = canvas.height = size;
      paint();
    }
  }).observe(canvas);

  $("intro").hidden = true;
  if (initial >= 0) gallery(initial);
  else go(-1);
}
