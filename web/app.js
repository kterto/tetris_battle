// Glue only: keys, socket and canvas. Every rule lives in the WebAssembly module.
const PHASES = ["idle", "waiting", "countdown", "playing", "refused", "left", "roundover", "matchover"];
const REFUSALS = ["", "That room does not exist.", "That room is full.", "The game stopped because the boards no longer matched.",
  "The game stopped because one player was out of contact for 10 seconds."];
const KEYS = {
  ArrowLeft: 1, ArrowRight: 2, Space: 3, ArrowDown: 4, ArrowUp: 5, KeyX: 5, KeyZ: 6,
  KeyC: 7, ShiftLeft: 7, ShiftRight: 7,
};
const COLORS = ["#26292c", "#3bc9db", "#ffd43b", "#cc5de8", "#69db7c", "#ff6b6b", "#4c6ef5", "#ff922b", "#8d959c", "#8d959c"];
const BOMB = 9, METER_LINES = 20;
// Where things sit in the view; see client/exports.blood.
const CODE = 12, OURS = 18, THEIRS = 229, MATCH = 440, VIEW = 448, BUFFER = 4096;
const KNOCKED = 0, HELD = 1, NEXT = 2, WAITING = 7, SENT = 8, KOS = 10, CELLS = 11, GHOST = 10;

// Inside the match part of the view.
const ROUND = 0, CLOCK = 1, OUR_WINS = 3, THEIR_WINS = 4, RESULT = 5, REASON = 6, REMATCH = 7;
const LAST_SECONDS = 10, GO_TICKS = 45;

const $ = (id) => document.getElementById(id);
const { instance } = await WebAssembly.instantiateStreaming(fetch("/client.wasm"));
const wasm = instance.exports;
wasm.__wasm_call_ctors?.();
const session = wasm.client_new();
const buffer = wasm.blood_alloc(BUFFER, 16) >>> 0;
const bytes = (n) => new Uint8Array(wasm.memory.buffer, buffer, n);

let socket;
let lost = false;

function connect(firstMessage) {
  $("lobby").hidden = true;
  $("status").textContent = "Connecting…";
  socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/play`);
  socket.binaryType = "arraybuffer";
  socket.onopen = () => socket.send(firstMessage);
  socket.onmessage = ({ data }) => {
    bytes(data.byteLength).set(new Uint8Array(data));
    wasm.client_receive(session, buffer, data.byteLength);
  };
  socket.onclose = () => { lost = true; };
}

function join(code) {
  const text = new TextEncoder().encode(code.trim().toUpperCase());
  bytes(text.length).set(text);
  const out = buffer + 64;
  const n = wasm.client_join(buffer, text.length, out, BUFFER - 64);
  if (!n) {
    $("status").textContent = "A room code has 6 letters and numbers.";
    return;
  }
  connect(new Uint8Array(wasm.memory.buffer, out, n).slice());
}

function flush() {
  for (let n; (n = wasm.client_out(session, buffer, BUFFER)); ) {
    if (socket.readyState === WebSocket.OPEN) socket.send(bytes(n).slice());
  }
}

const painted = {};
function changed(id, values) {
  const key = values.join();
  if (painted[id] === key) return false;
  painted[id] = key;
  return true;
}

function square(g, x, y, size, kind) {
  g.fillStyle = COLORS[kind % GHOST];
  g.fillRect(x + 1, y + 1, size - 2, size - 2);
  if (kind > GHOST) {
    g.fillStyle = "#1b1d1f";
    g.fillRect(x + 4, y + 4, size - 8, size - 8);
  }
  if (kind === BOMB) {
    g.fillStyle = "#14171a";
    g.beginPath();
    g.arc(x + size / 2, y + size / 2, size * 0.36, 0, 2 * Math.PI);
    g.fill();
    g.fillStyle = "#ffe066";
    g.beginPath();
    g.arc(x + size / 2, y + size / 2, size * 0.17, 0, 2 * Math.PI);
    g.fill();
  }
}

/** One red block per waiting line, from the floor up. */
function paintMeter(id, lines) {
  if (!changed(id, [lines])) return;
  const canvas = $(id);
  const g = canvas.getContext("2d");
  const size = canvas.height / METER_LINES;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = "#f03e3e";
  for (let i = 1; i <= Math.min(lines, METER_LINES); i++) g.fillRect(1, canvas.height - i * size + 1, canvas.width - 2, size - 2);
}

function write(id, text) {
  if (changed(id, [text])) $(id).textContent = text;
}

function paintBoard(id, cells, knocked) {
  if (!changed(id, [knocked, ...cells])) return;
  const canvas = $(id);
  const g = canvas.getContext("2d");
  const size = canvas.width / 10;
  g.clearRect(0, 0, canvas.width, canvas.height);
  cells.forEach((kind, i) => square(g, (i % 10) * size, Math.floor(i / 10) * size, size, kind));
  if (!knocked) return;
  g.fillStyle = "rgb(0 0 0 / 55%)";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.font = "900 120px system-ui, sans-serif";
  g.textAlign = "center";
  g.lineWidth = 14;
  g.lineJoin = "round";
  g.strokeStyle = "#fff";
  g.fillStyle = "#e03131";
  g.strokeText("KO", canvas.width / 2, 340);
  g.fillText("KO", canvas.width / 2, 340);
}

/** Draws kinds one under the other, each centred in its own box. */
function paintPieces(id, kinds) {
  if (!changed(id, kinds)) return;
  const canvas = $(id);
  const g = canvas.getContext("2d");
  const size = 20, box = 75;
  g.clearRect(0, 0, canvas.width, canvas.height);
  kinds.forEach((kind, n) => {
    const bits = wasm.client_shape(kind);
    const at = [...Array(16).keys()].filter((i) => (bits >> i) & 1).map((i) => [i % 4, i >> 2]);
    const xs = at.map(([x]) => x), ys = at.map(([, y]) => y);
    const left = (canvas.width - (Math.min(...xs) + Math.max(...xs) + 1) * size) / 2;
    const top = n * box + (box - (Math.min(...ys) + Math.max(...ys) + 1) * size) / 2;
    for (const [x, y] of at) square(g, left + x * size, top + y * size, size, kind);
  });
}

function paintSide(view, at, side, nextCount) {
  paintBoard(`${side}s`, view.subarray(at + CELLS, at + CELLS + 200), view[at + KNOCKED]);
  paintPieces(`${side}-hold`, view.subarray(at + HELD, at + HELD + 1));
  paintPieces(`${side}-next`, view.subarray(at + NEXT, at + NEXT + nextCount));
  paintMeter(`${side}-meter`, view[at + WAITING]);
  write(`${side}-kos`, view[at + KOS]);
  write(`${side}-sent`, view[at + SENT] + 256 * view[at + SENT + 1]);
}

function playingStatus(view) {
  if (view[MATCH + CLOCK] + view[MATCH + CLOCK + 1] === 0) return "Time! Waiting for your friend to finish…";
  if (view[3]) return "Your friend's board may be wrong.";
  if (view[OURS + KNOCKED]) return "You were knocked out!";
  return view[THEIRS + KNOCKED] ? "KO! You knocked out your friend." : "";
}

function paintWins(id, wins, who) {
  if (!changed(id, [wins])) return;
  $(id).replaceChildren(...[0, 1].map((n) => Object.assign(document.createElement("i"), { className: n < wins ? "won" : "" })));
  $(id).setAttribute("aria-label", `${who} won ${wins} of 2 rounds`);
}

/** What the banner says as [headline, detail], or nothing. */
function bannerText(phase, view, match, ourTick) {
  if (phase === "countdown") return [String(view[2]), `Round ${match[ROUND]}`];
  if (phase === "playing" && ourTick < GO_TICKS) return ["GO!", ""];
  if (phase !== "roundover" && phase !== "matchover") return;
  const lines = (at) => view[at + SENT] + 256 * view[at + SENT + 1];
  const reason = ["Same KOs and same lines. This round is played again.", "5 KOs!", "More KOs", "Same KOs, more lines sent"][match[REASON]];
  const score = `KOs ${view[OURS + KOS]} to ${view[THEIRS + KOS]}, lines sent ${lines(OURS)} to ${lines(THEIRS)}`;
  const headline = phase === "matchover"
    ? ["", "You win the match!", "You lose the match"][match[RESULT]]
    : ["", `You win round ${match[ROUND]}`, `You lose round ${match[ROUND]}`, "It's a tie"][match[RESULT]];
  const rematch = phase === "matchover" ? ["", "\nWaiting for your friend to accept…", "\nYour friend wants to play again!", ""][match[REMATCH]] : "";
  return [headline, `${reason}\n${score}${rematch}`];
}

function paintMatch(phase, view, ourTick) {
  const match = view.subarray(MATCH);
  const seconds = match[CLOCK] + 256 * match[CLOCK + 1];
  write("clock", `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`);
  $("clock").classList.toggle("short", seconds <= LAST_SECONDS);
  paintWins("our-wins", match[OUR_WINS], "You");
  paintWins("their-wins", match[THEIR_WINS], "Your friend");
  const text = bannerText(phase, view, match, ourTick);
  $("banner").hidden = !text;
  if (text) {
    write("headline", text[0]);
    write("detail", text[1]);
  }
  $("rematch").hidden = phase !== "matchover" || (match[REMATCH] & 1) === 1;
  return text;
}

function show() {
  wasm.client_view(session, buffer, BUFFER);
  const view = bytes(VIEW).slice();
  const numbers = new DataView(view.buffer);
  const phase = PHASES[view[0]];
  const code = new TextDecoder().decode(view.subarray(CODE, OURS)).trim();
  const started = phase === "countdown" || phase === "playing" || phase === "roundover" || phase === "matchover" || phase === "left";
  if (code && location.hash !== `#${code}`) history.replaceState(null, "", `#${code}`);
  $("invite").hidden = phase !== "waiting";
  $("game").hidden = !started;
  $("score").hidden = !started;
  $("keys").hidden = !started;
  if ($("link").value !== location.href) $("link").value = location.href;
  const ourTick = numbers.getUint32(4, true);
  let banner;
  if (started) {
    paintSide(view, OURS, "our", 5);
    paintSide(view, THEIRS, "their", 1);
    banner = paintMatch(phase, view, ourTick);
  }
  const status = {
    waiting: "Waiting for your friend…",
    countdown: String(view[2]),
    playing: playingStatus(view),
    roundover: banner?.[0],
    matchover: banner?.[0],
    refused: REFUSALS[view[1]],
    left: "Your friend left the game.",
  }[phase];
  const ended = phase === "refused" || phase === "left";
  if (lost && !ended) $("status").textContent = "The connection was lost.";
  else if (status !== undefined && $("status").textContent !== status) $("status").textContent = status;
  Object.assign(document.body.dataset, {
    phase, broken: view[3], ourTick, theirTick: numbers.getUint32(8, true),
  });
}

let last = performance.now();
function advance() {
  const now = performance.now();
  if (socket && !lost) {
    wasm.client_run(session, Math.round((now - last) * 1000));
    flush();
  }
  last = now;
}

function frame() {
  advance();
  if (socket) show();
  requestAnimationFrame(frame);
}

addEventListener("keydown", (e) => {
  const key = KEYS[e.code];
  if (!key || $("game").hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (!e.repeat) wasm.client_key(session, key, 1);
});
addEventListener("keyup", (e) => {
  if (KEYS[e.code]) wasm.client_key(session, KEYS[e.code], 0);
});
addEventListener("blur", () => wasm.client_release(session));
$("create").onclick = () => {
  const n = wasm.client_create(buffer, BUFFER);
  connect(bytes(n).slice());
};
$("join").onsubmit = (e) => {
  e.preventDefault();
  join($("code").value);
};
$("rematch").onclick = () => wasm.client_rematch(session);
$("copy").onclick = async () => {
  await navigator.clipboard.writeText($("link").value);
  $("copy").textContent = "Copied";
};
if (location.hash) join(location.hash.slice(1));
requestAnimationFrame(frame);
new Worker("/ticker.js").onmessage = advance;
