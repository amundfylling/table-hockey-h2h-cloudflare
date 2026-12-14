// Fixed print colours. Both formats share a 1080px grid and leave room for story UI.
const ink = "#15181B", paper = "#F4F3EF", teal = "#1D6A59", red = "#D4532A";
const mint = "#4DBFA3", orange = "#F07A52", forest = "#183A33";
const face = '"Schibsted Grotesk", "Golos Text", sans-serif';
const digits = '"Barlow Condensed", sans-serif';
export const posterFonts = [`800 60px ${face}`, `600 60px ${face}`, `600 60px ${digits}`];
const left = 68, right = 1012, width = right - left;

// Fit the type itself. Canvas fillText's maxWidth otherwise distorts long names.
function text(c, value, x, y, size, max, color, align = "left", style = "bold") {
  const font = style === "number" ? digits : face;
  const weight = style === "bold" ? 800 : 600;
  c.font = `${weight} ${size}px ${font}`;
  const measured = c.measureText(value).width;
  if (measured > max) {
    size *= max / measured;
    c.font = `${weight} ${size}px ${font}`;
  }
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(value, x, y + c.measureText("H").actualBoundingBoxAscent / 2);
}

function rule(c, y, color) {
  c.fillStyle = color;
  c.fillRect(left, y, width, 3);
}

function frame(c, fg, bottom, index) {
  c.save();
  c.translate(left, 79);
  c.transform(1, 0, -.19, 1, 0, 0);
  text(c, "H2H", 0, 0, 54, 127, fg);
  c.restore();
  text(c, "Table Hockey", 211, 81, 35, 300, fg, "left", "label");
  text(c, "2026 Wrapped", right, 81, 39, 440, fg, "right");
  rule(c, 135, fg);
  rule(c, bottom - 139, fg);
  text(c, `0${index + 1} / 05`, left, bottom - 81, 34, 200, fg, "left", "label");
  text(c, "h2h.puck.no/wrapped", right, bottom - 81, 36, 670, fg, "right", "label");
}

// Pack real games into rows. Only the last row may have unused space.
function grid(n, y, height, aspect, paint) {
  const columns = Math.min(n, Math.ceil(Math.sqrt(n * width / (height * aspect))));
  const rows = Math.ceil(n / columns);
  const dx = Math.min(width / columns, height * aspect / rows);
  const dy = dx / aspect;
  const x0 = (1080 - dx * columns) / 2;
  const y0 = y + (height - dy * rows) / 2;
  for (let i = 0; i < n; i++) {
    paint(i, x0 + (i % columns + .5) * dx, y0 + (Math.floor(i / columns) + .5) * dy, dx, dy);
  }
}

function result(c, code, x, y, size) {
  c.fillStyle = code === "A" ? teal : code === "B" ? red : ink;
  if (code === "A") {
    c.beginPath();
    c.arc(x, y, size / 2, 0, 2 * Math.PI);
    c.fill();
  } else {
    const h = code === "B" ? size : size * .28;
    c.fillRect(x - size / 2, y - h / 2, size, h);
  }
}

function season(c, d, name, extra) {
  const parts = name.trim().split(/\s+/);
  const surname = parts.pop();
  const offset = extra * .26;
  if (parts.length) text(c, parts.join(" "), left, 234 + offset, 119, width, ink);
  text(c, surname, left, (parts.length ? 379 : 310) + offset, 138, width, ink);
  text(c, `${d.total} game${d.total === 1 ? "" : "s"}`, left, 525 + offset, 47, 460, ink);
  text(c, `${d.rate} win rate`, right, 525 + offset, 47, 470, ink, "right");
  grid(d.total, 595 + offset, 395 + extra - offset, 1, (i, x, y, dx) => {
    result(c, d.results[i], x, y, Math.min(250, dx * .86));
  });
  [[d.wins, d.wins === 1 ? "Win" : "Wins", "A"],
    [d.draws, d.draws === 1 ? "Draw" : "Draws", "D"],
    [d.losses, d.losses === 1 ? "Loss" : "Losses", "B"]]
    .forEach(([amount, label, code], i) => {
      const x = left + i * 330;
      result(c, code, x + 19, 1103 + extra, 38);
      text(c, amount, x + 62, 1082 + extra, 101, 213, ink, "left", "number");
      text(c, label, x + 62, 1153 + extra, 37, 219, ink, "left", "label");
    });
}

function headline(c, number, label, color, extra) {
  text(c, number, left - 6, 423 + extra * .32, 334, 625, color, "left", "number");
  text(c, label, right, 510 + extra * .32, 59, 310, color, "right");
}

function goals(c, d, extra) {
  headline(c, d.goals.toLocaleString("en-US"), d.goals === 1 ? "goal" : "goals", paper, extra);
  const highest = Math.max(1, ...d.months);
  const step = width / 12;
  const base = 932 + extra;
  d.months.forEach((n, i) => {
    const x = left + (i + .5) * step;
    const height = n / highest * (263 + extra * .48);
    c.fillStyle = n === highest ? orange : paper;
    c.fillRect(x - step * .43, base - height, step * .86, height);
    if (n) text(c, n, x, base - height - 33, 35, step - 3, paper, "center", "number");
    text(c, "JFMAMJJASOND"[i], x, base + 44, 34, step, paper, "center", "label");
  });
  text(c, `${d.average} per game`, left, 1102 + extra, 44, 447, paper);
  text(c, `${d.high} in one game`, right, 1102 + extra, 44, 467, paper, "right");
}

function rivals(c, d, extra) {
  text(c, "Top rivals", left, 364 + extra * .2, 120, width, paper);
  const spacing = (708 + extra * .8) / 3;
  d.top.forEach((r, i) => {
    const y = 539 + extra * .2 + spacing * (i + (3 - d.top.length) / 2);
    text(c, r.name, left, y, 67, 720, paper);
    text(c, `${r.games} game${r.games === 1 ? "" : "s"}`, right, y, 41, 196, paper, "right", "label");
    let x = left;
    for (const [n, color] of [[r.wins, mint], [r.draws, paper], [r.losses, orange]]) {
      const length = width * n / r.games;
      c.fillStyle = color;
      c.fillRect(x, y + 63, length, 17);
      x += length;
    }
    text(c, `${r.wins} W     ${r.draws} D     ${r.losses} L`,
      left, y + 127, 41, width, paper, "left", "label");
  });
}

function peak(c, d, extra, streak) {
  const n = d.scores.length;
  headline(c, n, streak ? "wins in a row" : n === 1 ? "game" : "games", ink, extra);
  // Individual scores are only useful while they can still be read at phone size.
  const showScores = n <= 40;
  grid(n, 625 + extra * .35, 387 + extra * .65, showScores ? 1.8 : 1, (i, x, y, dx, dy) => {
    if (showScores) {
      text(c, d.scores[i], x, y, Math.min(136, dy * .85), dx * .83, ink, "center", "number");
    } else {
      c.fillStyle = ink;
      c.fillRect(x - dx * .39, y - dy * .39, dx * .78, dy * .78);
    }
  });
  text(c, streak ? "Longest streak" : "Busiest day", left, 1102 + extra, 45, 400, ink);
  text(c, d.span, right, 1102 + extra, 43, 520, ink, "right", "label");
}

function opponents(c, d, extra) {
  headline(c, d.opponents, d.opponents === 1 ? "opponent" : "opponents", ink, extra);
  grid(d.opponents, 626 + extra * .35, 332 + extra * .65, 1, (i, x, y, size) => {
    const r = Math.min(130, size * .42);
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = ink;
    c.fill();
    if (i < d.opponents - d.rematches) {
      c.beginPath();
      c.arc(x, y, r * .68, 0, 2 * Math.PI);
      c.fillStyle = mint;
      c.fill();
    }
  });
  for (const [i, label] of ["Played once", "Played twice or more"].entries()) {
    const x = i === 0 ? left : 497;
    c.beginPath();
    c.arc(x + 18, 1060 + extra, 15, 0, 2 * Math.PI);
    c.lineWidth = 6;
    c.strokeStyle = ink;
    c.stroke();
    if (i) c.fill();
    text(c, i ? d.rematches : d.opponents - d.rematches, x + 58,
      1058 + extra, 101, 350, ink, "left", "number");
    text(c, label, x + 58, 1140 + extra, 40, 454, ink, "left", "label");
  }
}

export function drawPoster(canvas, data, name, index, story, resolution = 1080) {
  const h = story ? 1920 : 1350;
  canvas.width = resolution;
  canvas.height = Math.round(resolution * h / 1080);
  const c = canvas.getContext("2d");
  c.scale(resolution / 1080, resolution / 1080);
  const { id } = data.cards[index];
  const bg = [paper, ink, forest, orange, mint][index];
  const fg = [ink, paper, paper, ink, ink][index];
  c.fillStyle = bg;
  c.fillRect(0, 0, 1080, h);
  const inset = story ? 188 : 0;
  const extra = h - inset * 2 - 1350;
  c.translate(0, inset);
  frame(c, fg, 1350 + extra, index);
  if (id === "season") return season(c, data, name, extra);
  text(c, name, left, 215, 58, width, fg);
  if (id === "goals") goals(c, data, extra);
  if (id === "rivals") rivals(c, data, extra);
  if (id === "day" || id === "streak") peak(c, data, extra, id === "streak");
  if (id === "opponents") opponents(c, data, extra);
}
