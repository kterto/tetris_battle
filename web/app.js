// Glue only: keys, socket and canvas. Every rule lives in the WebAssembly module.
const PHASES = ["idle", "waiting", "countdown", "playing", "refused", "left"];
const REFUSALS = ["", "That room does not exist.", "That room is full.", "The game stopped because the boards no longer matched."];
const KEYS = { ArrowLeft: 1, ArrowRight: 2, Space: 3 };
const COLORS = ["", "#3bc9db", "#ffd43b", "#cc5de8", "#69db7c", "#ff6b6b", "#4c6ef5", "#ff922b"];
const CELLS = 18, VIEW = 418, BUFFER = 4096;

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
function paint(id, cells) {
  const key = cells.join();
  if (painted[id] === key) return;
  painted[id] = key;
  const canvas = $(id);
  const g = canvas.getContext("2d");
  const size = canvas.width / 10;
  for (let i = 0; i < 200; i++) {
    const x = (i % 10) * size, y = Math.floor(i / 10) * size;
    g.fillStyle = "#1b1d1f";
    g.fillRect(x, y, size, size);
    g.fillStyle = cells[i] ? COLORS[cells[i]] : "#26292c";
    g.fillRect(x + 1, y + 1, size - 2, size - 2);
  }
}

function show() {
  wasm.client_view(session, buffer, BUFFER);
  const view = bytes(VIEW).slice();
  const numbers = new DataView(view.buffer);
  const phase = PHASES[view[0]];
  const code = new TextDecoder().decode(view.subarray(12, CELLS)).trim();
  const started = phase === "countdown" || phase === "playing" || phase === "left";
  if (code && location.hash !== `#${code}`) history.replaceState(null, "", `#${code}`);
  $("invite").hidden = phase !== "waiting";
  $("game").hidden = !started;
  $("keys").hidden = !started;
  if ($("link").value !== location.href) $("link").value = location.href;
  if (started) {
    paint("ours", view.subarray(CELLS, CELLS + 200));
    paint("theirs", view.subarray(CELLS + 200, VIEW));
  }
  const status = {
    waiting: "Waiting for your friend…",
    countdown: String(view[2]),
    playing: view[3] ? "Your friend's board may be wrong." : "",
    refused: REFUSALS[view[1]],
    left: "Your friend left the game.",
  }[phase];
  const ended = phase === "refused" || phase === "left";
  if (lost && !ended) $("status").textContent = "The connection was lost.";
  else if (status !== undefined && $("status").textContent !== status) $("status").textContent = status;
  Object.assign(document.body.dataset, {
    phase, broken: view[3], ourTick: numbers.getUint32(4, true), theirTick: numbers.getUint32(8, true),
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
  if (!key || $("game").hidden) return;
  e.preventDefault();
  if (key === 3 && e.repeat) return;
  wasm.client_press(session, key);
});
$("create").onclick = () => {
  const n = wasm.client_create(buffer, BUFFER);
  connect(bytes(n).slice());
};
$("join").onsubmit = (e) => {
  e.preventDefault();
  join($("code").value);
};
$("copy").onclick = async () => {
  await navigator.clipboard.writeText($("link").value);
  $("copy").textContent = "Copied";
};
if (location.hash) join(location.hash.slice(1));
requestAnimationFrame(frame);
new Worker("/ticker.js").onmessage = advance;
