// Draws the boards and the few things that move. Colours come from the theme in style.css.
import { onSettings } from "./settings.js";

const $ = (id) => document.getElementById(id);
// Canvases have twice the pixels of their size, so squares stay sharp.
const CELL = 60, METER_LINES = 20, SMALL = 32;
const GARBAGE = 8, BOMB = 9, GHOST = 10;
const less = matchMedia("(prefers-reduced-motion: reduce)");

let colors, marks;
const painted = {};
onSettings((settings) => {
  document.documentElement.dataset.theme = settings.theme;
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(`--${name}`).trim();
  colors = {
    pieces: ["", ...[1, 2, 3, 4, 5, 6, 7].map((n) => color(`piece-${n}`))],
    ...Object.fromEntries(["board", "line", "ink", "ghost", "garbage", "bomb", "hot", "dim", "mark"].map((n) => [n, color(n)])),
  };
  marks = settings.marks;
  for (const id in painted) delete painted[id];
});

function changed(id, values) {
  const key = values.join();
  if (painted[id] === key) return false;
  painted[id] = key;
  return true;
}

/** One line shape per piece, inside a box from -1 to 1. */
const MARKS = [
  [], [[-1, 0], [1, 0]], [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8], [-0.8, -0.8]], [[-1, 0], [1, 0], [0, 0], [0, -1], [0, 1]],
  [[-0.8, 0.8], [0.8, -0.8]], [[-0.8, -0.8], [0.8, 0.8]], [[-0.9, 0.5], [0, -0.6], [0.9, 0.5]], [[-0.9, -0.5], [0, 0.6], [0.9, -0.5]],
];

function mark(g, x, y, size, kind) {
  g.strokeStyle = colors.mark;
  g.lineWidth = size / 11;
  g.lineJoin = g.lineCap = "round";
  g.beginPath();
  for (const [a, b] of MARKS[kind]) g.lineTo(x + size / 2 + a * size * 0.2, y + size / 2 + b * size * 0.2);
  g.stroke();
}

function square(g, x, y, size, kind) {
  const piece = kind % GHOST;
  g.fillStyle = kind > GHOST ? colors.ghost : kind === GARBAGE ? colors.garbage : kind === BOMB ? colors.ink : colors.pieces[piece];
  g.fillRect(x + 1, y + 1, size - 2, size - 2);
  if (kind > GHOST) {
    g.strokeStyle = colors.pieces[piece];
    g.lineWidth = 3;
    g.strokeRect(x + 4.5, y + 4.5, size - 9, size - 9);
  } else if (kind === BOMB) {
    g.fillStyle = colors.bomb;
    g.beginPath();
    g.arc(x + size / 2, y + size / 2, size * 0.24, 0, 2 * Math.PI);
    g.fill();
  } else if (marks && kind < GARBAGE) mark(g, x, y, size, kind);
}

export function write(id, text) {
  if (changed(id, [text])) $(id).textContent = text;
}

export function paintBoard(id, cells, knocked) {
  if (!changed(id, [knocked, ...cells])) return;
  const canvas = $(id);
  const g = canvas.getContext("2d");
  g.fillStyle = colors.board;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = colors.line;
  for (let i = 1; i < 10; i++) g.fillRect(i * CELL - 1, 0, 2, canvas.height);
  for (let i = 1; i < 20; i++) g.fillRect(0, i * CELL - 1, canvas.width, 2);
  cells.forEach((kind, i) => kind && square(g, (i % 10) * CELL, Math.floor(i / 10) * CELL, CELL, kind));
  if (!knocked) return;
  g.fillStyle = colors.dim;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.font = "700 180px system-ui, sans-serif";
  g.textAlign = "center";
  g.fillStyle = colors.ink;
  g.fillText("KO", canvas.width / 2, 660);
}

/** Draws kinds one under the other, against the side nearest their board. */
export function paintPieces(id, kinds, shapeOf, toRight) {
  if (!changed(id, kinds)) return;
  const canvas = $(id);
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, canvas.width, canvas.height);
  kinds.forEach((kind, n) => {
    const bits = shapeOf(kind);
    const at = [...Array(16).keys()].filter((i) => (bits >> i) & 1).map((i) => [i % 4, i >> 2]);
    const left = Math.min(...at.map(([x]) => x)), top = Math.min(...at.map(([, y]) => y));
    const start = toRight ? canvas.width - (Math.max(...at.map(([x]) => x)) - left + 1) * SMALL : 0;
    for (const [x, y] of at) square(g, start + (x - left) * SMALL, n * 104 + (y - top) * SMALL, SMALL, kind);
  });
}

/** One block per waiting line, from the floor up. */
export function paintMeter(id, lines) {
  if (!changed(id, [lines])) return;
  const canvas = $(id);
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = colors.hot;
  const size = canvas.height / METER_LINES;
  for (let i = 1; i <= Math.min(lines, METER_LINES); i++) g.fillRect(0, canvas.height - i * size + 1, canvas.width, size - 2);
}

// Moving things go on one canvas over both boards, and only while there are any.
const CLOSE_MS = 220, FLY_MS = 320, GAP_MS = 45;
let moving = [];

const ease = (t) => t * t * (3 - 2 * t);
const between = (a, b, t) => a + (b - a) * t;

/** Where an element is inside the overlay, which covers the whole game, in CSS pixels. */
function place(id) {
  const box = $(id).getBoundingClientRect(), base = $("game").getBoundingClientRect();
  return { x: box.left - base.left, y: box.top - base.top, w: box.width, h: box.height };
}

/** Turns the removed rows, given as bits, into bars that close. */
export function closeRows(board, rows) {
  if (less.matches) return;
  const { x, y, w, h } = place(board);
  for (let row = 0; row < 20; row++) {
    if (!((rows >> row) & 1)) continue;
    moving.push({ from: performance.now(), ms: CLOSE_MS, draw: (g, t) => {
      const width = w * (1 - ease(t));
      g.fillStyle = colors.ink;
      g.fillRect(x + (w - width) / 2, y + (row * h) / 20 + 0.5, width, h / 20 - 1);
    } });
  }
}

/** Sends one bar per line from a board to the other one's meter. */
export function flyLines(board, meter, lines) {
  if (less.matches) return;
  const start = place(board), end = place(meter), size = start.h / 20;
  for (let i = 0; i < Math.min(lines, METER_LINES); i++) {
    moving.push({ from: performance.now() + CLOSE_MS / 2 + i * GAP_MS, ms: FLY_MS, draw: (g, t) => {
      const p = ease(t), y = start.y + start.h - (i + 1) * size;
      g.fillStyle = colors.hot;
      g.fillRect(between(start.x + start.w / 2 - size, end.x, p), y + between(size * 0.35, 1, p), between(size * 2, end.w, p), between(size * 0.3, size - 2, p));
    } });
  }
}

export function paintMoving() {
  const canvas = $("effects");
  if (moving.length === 0 && canvas.hidden) return;
  const now = performance.now();
  moving = moving.filter((m) => now < m.from + m.ms);
  canvas.hidden = false;
  const { clientWidth: w, clientHeight: h } = canvas;
  const sharp = devicePixelRatio;
  if (canvas.width !== Math.round(w * sharp) || canvas.height !== Math.round(h * sharp)) {
    canvas.width = Math.round(w * sharp);
    canvas.height = Math.round(h * sharp);
  }
  const g = canvas.getContext("2d");
  g.setTransform(sharp, 0, 0, sharp, 0, 0);
  g.clearRect(0, 0, w, h);
  for (const m of moving) if (now >= m.from) m.draw(g, (now - m.from) / m.ms);
  canvas.hidden = moving.length === 0;
}
