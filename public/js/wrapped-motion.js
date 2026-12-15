// Draw in a square design space. The clock is owned by the story, so a held
// frame, a resize and the reduced-motion version all show the same results.
const ink = "#15181B", paper = "#F4F3EF", green = "#1D6A59", red = "#D4532A";
const mint = "#4DBFA3", orange = "#F07A52";
const turn = Math.PI * 2;
const ease = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;

function label(c, text, x, y, size, width, color, align = "center", figures = false) {
  const font = figures ? '"Barlow Condensed"' : '"Schibsted Grotesk", "Golos Text"';
  const weight = figures ? 600 : 700;
  c.font = `${weight} ${size}px ${font}, sans-serif`;
  const scale = Math.min(1, width / c.measureText(text).width);
  if (scale < 1) c.font = `${weight} ${size * scale}px ${font}, sans-serif`;
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(text, x, y + c.measureText("H").actualBoundingBoxAscent / 2);
}

function disc(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, turn);
  c.fill();
}

// The opening pattern is a weave of the player's results. The season chapter
// resolves it into three arcs with lengths proportional to wins, draws and losses.
function record(c, d, opening, t) {
  c.save();
  c.translate(500, 500);
  const colors = opening ? { A: mint, B: orange, D: paper } : { A: green, B: red, D: ink };
  for (let ring = 0; ring < 5; ring++) {
    const radius = 269 + ring * 50;
    const count = 36 + ring * 12;
    const offset = opening ? t * (ring % 2 ? -.05 : .055) + ring * .22 : -Math.PI / 2;
    if (opening) {
      for (let i = 0; i < count; i++) {
        const a = offset + i * turn / count;
        const result = d.results[(i + ring * 43) % d.total];
        c.save();
        c.rotate(a);
        c.fillStyle = colors[result];
        if (ring === 1 || ring === 4) disc(c, radius, 0, 18, colors[result]);
        else c.fillRect(radius - 20, -16, 40, 32);
        c.restore();
      }
    } else {
      let a = offset;
      const progress = ease((t - ring * .11) / 1.55);
      for (const [n, color] of [[d.wins, green], [d.draws, ink], [d.losses, red]]) {
        const length = turn * progress * n / d.total;
        if (length > 0) {
          c.beginPath();
          c.arc(0, 0, radius, a, a + length);
          c.strokeStyle = color;
          c.lineWidth = 39;
          c.stroke();
        }
        a += length;
      }
    }
  }
  if (opening) {
    c.transform(1, 0, -.12, 1, 0, 0);
    label(c, "26", -8, -22, 432, 355, paper, "center", true);
  } else {
    c.globalAlpha = ease((t - .8) / .75);
    label(c, d.rate, 0, -43, 166, 360, ink, "center", true);
    label(c, "win rate", 0, 85, 46, 300, ink);
  }
  c.restore();
}

function goals(c, d, t) {
  const max = Math.max(1, ...d.months);
  d.months.forEach((value, i) => {
    const x = 60 + i * 80;
    const height = value / max * 613 * ease((t - i * .07) / 1.15);
    c.fillStyle = value === max ? orange : paper;
    c.fillRect(x - 32, 798 - height, 64, Math.max(height, 3));
    if (value) label(c, value, x, 754 - height, 49, 75, paper, "center", true);
    label(c, "JFMAMJJASOND"[i], x, 858, 39, 60, paper);
  });
}

function opponents(c, d, t) {
  // One dot per opponent. The players met more than once form the solid centre.
  // Sunflower layout: the half-step offset keeps the first dots from bunching
  // up in the middle, and the size cap keeps small counts from touching.
  const n = d.opponents, spin = .85 * (1 - ease(t / 2));
  const spread = 490 * (1 - .55 / Math.sqrt(n));
  const at = (i) => {
    const r = spread * Math.sqrt((i + .5) / (n + .5)), angle = i * 2.3999632297 + spin;
    return [500 + r * Math.cos(angle), 500 + r * Math.sin(angle)];
  };
  const [x0, y0] = at(0), [x3, y3] = at(3);
  const gap = n > 3 ? .46 * Math.hypot(x3 - x0, y3 - y0) : Infinity;
  const base = Math.min(124, 330 / Math.sqrt(n), gap);
  for (let i = 0; i < n; i++) {
    const f = i / n;
    const size = base * ease((t - f * 1.4) / .55);
    if (!size) continue;
    const [x, y] = at(i);
    disc(c, x, y, size, ink);
    // Fill in repeat opponents as the second line appears.
    const fill = i < d.rematches ? ease((t - 1.2 - f * .6) / .4) : 0;
    if (fill < 1) disc(c, x, y, size * .69 * (1 - fill), mint);
  }
}

function rivals(c, d, t) {
  d.top.forEach((r, i) => {
    const y = 500 + (i - (d.top.length - 1) / 2) * 270;
    const reveal = ease((t - i * .33) / .9);
    c.globalAlpha = reveal;
    label(c, r.name, 30, y - 66, 66, 785, paper, "left");
    label(c, r.games, 970, y - 76, 104, 130, paper, "right", true);
    let x = 30;
    for (const [value, color] of [[r.wins, mint], [r.draws, paper], [r.losses, orange]]) {
      const width = 940 * value / r.games * reveal;
      c.fillStyle = color;
      c.fillRect(x, y, width, 26);
      x += width;
    }
    label(c, `${r.wins} W     ${r.draws} D     ${r.losses} L`, 30, y + 82, 44, 870, paper, "left");
  });
  c.globalAlpha = 1;
}

function peak(c, d, t) {
  const n = d.scores.length;
  const cols = Math.ceil(Math.sqrt(n * .72));
  const rows = Math.ceil(n / cols);
  const dx = 980 / cols, dy = Math.min(dx * .72, 910 / rows);
  d.scores.forEach((score, i) => {
    const inRow = Math.min(cols, n - Math.floor(i / cols) * cols);
    const x = 500 + ((i % cols) - (inRow - 1) / 2) * dx;
    const y = 500 + (Math.floor(i / cols) - (rows - 1) / 2) * dy;
    const p = ease((t - i / n * 1.8) / .35);
    c.globalAlpha = p;
    label(c, score, x, y + (1 - p) * 40, Math.min(270, dy * .91), dx * .84, ink, "center", true);
  });
  c.globalAlpha = 1;
}

export function drawScene(canvas, data, chapter, seconds) {
  const c = canvas.getContext("2d");
  c.setTransform(canvas.width / 1000, 0, 0, canvas.height / 1000, 0, 0);
  c.clearRect(0, 0, 1000, 1000);
  switch (chapter) {
    case "intro":
    case "season": return record(c, data, chapter === "intro", seconds);
    case "goals": return goals(c, data, seconds);
    case "opponents": return opponents(c, data, seconds);
    case "rivals": return rivals(c, data, seconds);
    default: return peak(c, data, seconds);
  }
}
