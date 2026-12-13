// Print artwork uses the same fixed ink, cream, orange and teal as the site.
// Compose directly at export resolution. The small previews use the same drawing.
const ink = "#0F1113", cream = "#F4F3EF", orange = "#F07A52", teal = "#4DBFA3";
const forest = "#183A33", ice = "#DDEBE6", rust = "#D4532A";
const face = '"Schibsted Grotesk", "Golos Text", sans-serif';
const digits = '"Barlow Condensed", sans-serif';
export const posterFonts = [`800 60px ${face}`, `600 60px ${digits}`];

function type(c, text, x, y, size, color, width, align = "left", numeric = false) {
  c.fillStyle = color;
  c.font = numeric ? `600 ${size}px ${digits}` : `800 ${size}px ${face}`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillText(text, x, y, width);
}

function oval(c, x, y, rx, ry, color) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  c.fillStyle = color;
  c.fill();
}

function star(c, x, y, r, color, points = 4, inner = .22) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = i * Math.PI / points;
    const radius = i % 2 ? inner * r : r;
    c.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

// A screen-printed puck, drawn in local coordinates with an elliptical face and knurled edge.
function puck(c, x, y, scale, rotation, accent) {
  c.save();
  c.translate(x, y);
  c.rotate(rotation);
  c.scale(scale, scale);
  oval(c, 0, 73, 224, 101, cream);
  c.fillStyle = cream;
  c.fillRect(-224, 0, 448, 73);
  oval(c, 0, 0, 224, 101, cream);
  oval(c, 0, 73, 215, 92, ink);
  c.fillStyle = ink;
  c.fillRect(-215, 0, 430, 73);
  for (let a = .15; a < 3.05; a += .049) {
    const px = 214 * Math.cos(a);
    const py = 92 * Math.sin(a);
    c.fillStyle = a < .95 ? accent : "#4A525B";
    c.fillRect(px, py + 11, Math.sin(a) * 4, 47);
  }
  oval(c, 0, 0, 216, 96, cream);
  oval(c, 0, -2, 216, 90, ink);
  oval(c, 0, -2, 183, 73, accent);
  oval(c, 0, -2, 178, 69, ink);
  c.scale(1, .55);
  c.transform(1, 0, -.19, 1, 0, 0);
  type(c, "H2H", 0, -1, 119, cream, 262, "center");
  c.restore();
}

// Concentric speed lines have the same centre, so they stay continuous off the page.
function sweep(c, x, y, scale, rotation, color, stripe) {
  c.save();
  c.translate(x, y);
  c.rotate(rotation);
  c.scale(1, scale);
  for (let i = 0; i < 12; i++) {
    c.beginPath();
    c.arc(0, 0, 300 + 37 * i, 0, 2 * Math.PI);
    c.lineWidth = 35 - 2.6 * i;
    c.strokeStyle = i < 8 ? color : stripe;
    c.stroke();
  }
  c.restore();
}

function dots(c, x, y, color) {
  for (let i = 0; i < 18; i++) {
    for (let j = 0; j < 16; j++) {
      const r = 8 - Math.hypot(i, j) * .43;
      if (r > 0) oval(c, x + i * 19, y + j * 19, r, r, color);
    }
  }
}

function masthead(c, color, accent, y) {
  star(c, 87, y, 38, accent, 12, .61);
  type(c, "TABLE HOCKEY", 141, y, 37, color, 360);
  type(c, "2026 WRAPPED", 1016, y, 42, color, 470, "right");
}

function footer(c, color, y, n) {
  c.fillStyle = color;
  c.fillRect(64, y - 57, 952, 4);
  type(c, `0${n} / 05`, 64, y, 36, color, 190);
  type(c, "Get yours at h2h.puck.no/wrapped", 1016, y, 40, color, 763, "right");
}

function stat(c, x, y, stat, label, color, width) {
  type(c, stat, x, y, 134, color, width, "center", true);
  type(c, label, x, y + 101, 35, color, width, "center");
}

function cover(c, d, name, h, pad) {
  const center = h / 2;
  c.save();
  c.translate(0, center + 13);
  c.scale(1, pad ? .93 : .59);
  sweep(c, 337, 0, .47, -.35, ink, cream);
  c.restore();
  puck(c, 729, center - 17, 1.19, -.35, orange);
  star(c, 946, center - 178, 65, cream);
  star(c, 421, center + 72, 58, cream);
  star(c, 357, center + 113, 28, ink);
  const words = name.toUpperCase().split(/\s+/);
  const last = words.pop();
  const top = 193 + pad;
  type(c, words.join(" "), 61, top - 3, 98, ink, 951);
  type(c, last, 53, top + (words.length ? 139 : 69), 153, ink, 966);
  const y = h - pad - 348;
  stat(c, 187, y, d.total, d.total === 1 ? "GAME" : "GAMES", ink, 254);
  stat(c, 515, y, d.wins, d.wins === 1 ? "WIN" : "WINS", ink, 260);
  stat(c, 860, y, d.rate, "WIN RATE", ink, 304);
  type(c, `${d.draws} ${d.draws === 1 ? "draw" : "draws"}   /   ${d.losses} ${d.losses === 1 ? "loss" : "losses"}`,
    540, y + 177, 38, ink, 942, "center");
}

function goals(c, d, mid) {
  // The receding mesh widens toward the rim of the goal.
  c.save();
  c.translate(860, mid - 67);
  c.rotate(-.25);
  c.strokeStyle = forest;
  c.lineWidth = 6;
  for (let k = -12; k <= 12; k++) {
    c.beginPath();
    c.moveTo(k * 15, -330);
    c.lineTo(k * 62, 460);
    c.moveTo(-810, k * 36);
    c.lineTo(810, k * 36);
    c.stroke();
  }
  c.restore();
  type(c, d.goals, 47, mid - 148, 463, cream, 868, "left", true);
  type(c, d.goals === 1 ? "GOAL" : "GOALS", 59, mid + 107, 148, teal, 676);
  puck(c, 844, mid + 151, .88, -.51, teal);
  star(c, 944, mid - 131, 52, orange);
  type(c, `${d.average} per game`, 65, mid + 295, 65, cream, 926);
  type(c, `Single-game high   /   ${d.high}`, 66, mid + 383, 49, teal, 930);
}

function rivals(c, d, mid) {
  puck(c, 267, mid - 319, .81, .31, orange);
  puck(c, 805, mid - 333, .81, -.31, teal);
  star(c, 546, mid - 288, 121, rust, 15, .57);
  type(c, "VS", 546, mid - 282, 72, cream, 125, "center");
  type(c, "MOST PLAYED", 62, mid - 63, 108, ink, 954);
  d.top.forEach(({ name, games }, i) => {
    const y = mid + 90 + i * 140;
    c.fillStyle = i === 0 ? ink : forest;
    c.fillRect(63, y - 59, 955, 118);
    type(c, name, 88, y, 59, cream, 642);
    type(c, `${games} ${games === 1 ? "game" : "games"}`, 988, y, 44,
      i === 0 ? orange : ice, 222, "right");
  });
}

function peak(c, d, mid, streak) {
  c.save();
  c.translate(540, mid - 89);
  c.scale(1, .69);
  star(c, 0, 0, 510, orange, 21, .69);
  star(c, 0, 0, 421, ink, 21, .68);
  c.restore();
  type(c, streak ? d.streak : d.busiest, 540, mid - 121, 387, cream, 440, "center", true);
  star(c, 867, mid + 94, 85, cream);
  star(c, 177, mid - 226, 58, cream);
  const dayLabel = d.busiest === 1 ? "GAME IN A DAY" : "GAMES IN A DAY";
  type(c, streak ? "WINS IN A ROW" : dayLabel, 540, mid + 330,
    114, ink, 960, "center");
  type(c, streak ? "Longest streak of 2026" : d.date, 540, mid + 435, 48, ink, 942, "center");
}

function opponents(c, d, mid) {
  c.save();
  c.translate(540, mid - 82);
  c.rotate(-.36);
  for (let k = -4; k <= 4; k++) {
    const y = k * 70;
    c.beginPath();
    c.ellipse(0, 0, Math.abs(y) + 40, 320, 0, 0, 2 * Math.PI);
    c.moveTo(-Math.sqrt(320 ** 2 - y ** 2), y);
    c.lineTo(Math.sqrt(320 ** 2 - y ** 2), y);
    c.strokeStyle = teal;
    c.lineWidth = 4;
    c.stroke();
  }
  c.restore();
  sweep(c, 540, mid - 82, .28, -.36, orange, orange);
  oval(c, 540, mid - 82, 270, 203, forest);
  type(c, d.opponents, 540, mid - 108, 373, cream, 448, "center", true);
  star(c, 873, mid - 300, 73, cream);
  type(c, d.opponents === 1 ? "OPPONENT" : "OPPONENTS", 540, mid + 317, 125, cream, 959, "center");
  type(c, `${d.events} tournament${d.events === 1 ? "" : "s"}   /   ${d.days} playing day${d.days === 1 ? "" : "s"}`,
    540, mid + 423, 47, ice, 942, "center");
}

export function drawPoster(canvas, data, name, index, story, width = 1080) {
  const h = story ? 1920 : 1350;
  canvas.width = width;
  canvas.height = Math.round(width * h / 1080);
  const c = canvas.getContext("2d");
  c.scale(width / 1080, width / 1080);
  const { id } = data.cards[index];
  const pad = story ? 146 : 0;
  const mid = h / 2 + 43;
  const bg = [orange, ink, ice, teal, forest][index];
  const fg = [ink, cream, ink, ink, cream][index];
  c.fillStyle = bg;
  c.fillRect(0, 0, 1080, h);
  c.save();
  c.globalAlpha = .13;
  dots(c, 0, 0, fg);
  c.translate(1080, h);
  c.rotate(Math.PI);
  dots(c, 0, 0, fg);
  c.restore();
  if (id === "season") cover(c, data, name, h, pad);
  else {
    if (id === "goals") goals(c, data, mid);
    if (id === "rivals") rivals(c, data, mid);
    if (id === "streak" || id === "day") peak(c, data, mid, id === "streak");
    if (id === "opponents") opponents(c, data, mid);
    type(c, name.toUpperCase(), 540, 202 + pad, 89, fg, 952, "center");
  }
  masthead(c, fg, index === 0 ? ink : orange, 83 + pad);
  footer(c, fg, h - 77 - pad, index + 1);
}
