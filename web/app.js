// Glue only: keys, socket and screen. Every rule lives in the WebAssembly module.
import { ACTIONS, actionFor, keyNames, onSettings, settings } from "./settings.js";
import { closeRows, flyLines, paintBoard, paintMeter, paintMoving, paintPieces, write } from "./paint.js";
import { sound } from "./sound.js";
import { isOpen, openSettings } from "./dialog.js";

const PHASES = ["idle", "waiting", "countdown", "playing", "refused", "left", "gameover", "cut", "paused"];
const REFUSALS = ["", "That room does not exist.", "That room is full.", "The game stopped because the boards no longer matched.",
  "",
  "The server is full. Please try again in a few minutes.", "This room closed because nobody played in it for half an hour.",
  "This game is open in another tab."];
// Where things sit in the view; see client/exports.blood.
const CODE = 12, OURS = 18, THEIRS = 235, MATCH = 452, VIEW = 463, BUFFER = 4096;
const KNOCKED = 0, HELD = 1, NEXT = 2, WAITING = 7, SENT = 8, KOS = 10, LOCKS = 11, GONE = 12, CLEAR = 16, CELLS = 17;
// What the clear adds to its number of rows.
const SPIN = 8, AGAIN = 16, PERFECT = 32;
// What `client_cues` adds together; see client/session.blood.
const CLEARED = 16, CUES = [[1, "moved"], [2, "turned"], [4, "held"], [8, "landed"], [32, "sent"], [64, "hit"], [128, "knocked"], [256, "scored"]];

// Inside the match part of the view.
const GAME = 0, CLOCK = 1, OUR_WINS = 3, THEIR_WINS = 5, RESULT = 7, REASON = 8, REMATCH = 9, AWAY = 10;
const LAST_SECONDS = 10, GO_TICKS = 45;

const SERVER = document.querySelector("meta[name=game-server]").content || location.origin;

const $ = (id) => document.getElementById(id);
const { instance } = await WebAssembly.instantiate(await (await fetch("/client.wasm")).arrayBuffer());
const wasm = instance.exports;
wasm.__wasm_call_ctors?.();
let session = wasm.client_new();
const buffer = wasm.blood_alloc(BUFFER, 16) >>> 0;
const bytes = (n) => new Uint8Array(wasm.memory.buffer, buffer, n);

/** The server speaks every second. After this much silence the connection counts as dead. */
const SILENT_MS = 6000, RETRY_MS = 1000;

let socket;
/** Between the start page and going back to it. */
let inRoom = false;
/** The message that takes our seat back. A refreshed page finds it in this tab's storage. */
let ticket;
/** A connection made to take the seat back has not got it yet. */
let returning = false;
let heardAt = 0, retryAt = 0;
/** What the last frame showed. */
let before;

function hangUp() {
  if (!socket) return;
  socket.onopen = socket.onmessage = socket.onclose = null;
  socket.close();
  socket = undefined;
}

function connect(firstMessage) {
  hangUp();
  inRoom = true;
  heardAt = performance.now();
  socket = new WebSocket(`${SERVER.replace("http", "ws")}/play`);
  socket.binaryType = "arraybuffer";
  socket.onopen = () => socket.send(firstMessage);
  socket.onmessage = ({ data }) => {
    heardAt = performance.now();
    bytes(data.byteLength).set(new Uint8Array(data));
    wasm.client_receive(session, buffer, data.byteLength);
    if (!ticket) keepTicket();
  };
  socket.onclose = dropped;
}

/** Connects for a player who was not in a room. */
function enter(firstMessage) {
  $("lobby").hidden = true;
  $("status").textContent = "Connecting…";
  connect(firstMessage);
}

/** The boards stand still until we are back. */
function dropped() {
  hangUp();
  wasm.client_cut(session);
  returning = false;
  retryAt = performance.now() + RETRY_MS;
}

const SEAT = "seat";

function keepTicket() {
  const n = wasm.client_ticket(session, buffer, BUFFER);
  if (!n) return;
  ticket = bytes(n).slice();
  wasm.client_view(session, buffer, BUFFER);
  try { sessionStorage.setItem(SEAT, JSON.stringify({ code: codeIn(bytes(VIEW)), ticket: [...ticket] })); } catch { /* Then a refresh cannot come back. */ }
}

/** The ticket for this room that an earlier page in this tab left behind. */
function ticketFor(code) {
  try {
    const seat = JSON.parse(sessionStorage.getItem(SEAT));
    return seat?.code === code ? new Uint8Array(seat.ticket) : undefined;
  } catch { return undefined; }
}

/** Leaves any room and shows the start page, with the reason if there is one. */
function backToStart(reason = "") {
  if (socket?.readyState === WebSocket.OPEN) socket.send(bytes(wasm.client_leave(buffer, BUFFER)).slice());
  hangUp();
  before = ticket = undefined;
  inRoom = returning = false;
  try { sessionStorage.removeItem(SEAT); } catch { /* Nothing was kept. */ }
  session = wasm.client_new();
  wasm.client_repeat(session, settings.delay, settings.every);
  history.replaceState(null, "", "/");
  for (const id of ["invite", "clock", "game", "keys", "again"]) $(id).hidden = true;
  $("lobby").hidden = false;
  $("status").textContent = reason;
  document.body.dataset.phase = "idle";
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
  enter(new Uint8Array(wasm.memory.buffer, out, n).slice());
}

function flush() {
  for (let n; (n = wasm.client_out(session, buffer, BUFFER)); ) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(bytes(n).slice());
  }
}

function paintSide(view, at, side, nextCount) {
  paintBoard(`${side}s`, view.subarray(at + CELLS, at + CELLS + 200), view[at + KNOCKED]);
  paintPieces(`${side}-hold`, view.subarray(at + HELD, at + HELD + 1), wasm.client_shape, true);
  paintPieces(`${side}-next`, view.subarray(at + NEXT, at + NEXT + nextCount), wasm.client_shape);
  paintMeter(`${side}-meter`, view[at + WAITING]);
  write(`${side}-kos`, view[at + KOS]);
  write(`${side}-sent`, sentBy(view, at));
}

const codeIn = (view) => new TextDecoder().decode(view.slice(CODE, OURS)).trim();
const sentBy = (view, at) => view[at + SENT] + 256 * view[at + SENT + 1];

/** Shows and sounds what happened since the last frame. */
function react(phase, view) {
  const match = view.subarray(MATCH);
  const was = before;
  before = { phase, view, game: match[GAME], count: view[2], seconds: match[CLOCK] + 256 * match[CLOCK + 1] };
  const cues = wasm.client_cues(session);
  if (phase === "countdown" && before.count !== was?.count) sound("count");
  if (phase === "playing" && was?.phase === "countdown") sound("go");
  if (phase === "gameover" && was && was.phase !== "gameover") sound(["", "won", "lost", "tied"][match[RESULT]]);
  if (phase === "playing" && before.seconds !== was?.seconds && before.seconds > 0 && before.seconds <= LAST_SECONDS) sound("hurry");
  // Boards of different games have nothing to compare.
  if (was?.game !== before.game || (phase !== "playing" && phase !== "gameover")) return;
  // After a return, they show everything we missed at once.
  if (was.phase === "cut" || was.phase === "paused") return;
  for (const [cue, name] of CUES) if (cues & cue) sound(name);
  const rows = (at) => new DataView(view.buffer).getUint32(at + GONE, true);
  if (cues & CLEARED) sound(`cleared${Math.min(4, rows(OURS).toString(2).replaceAll("0", "").length)}`);
  for (const [at, us, them] of [[OURS, "our", "their"], [THEIRS, "their", "our"]]) {
    if (view[at + LOCKS] !== was.view[at + LOCKS] && rows(at)) {
      closeRows(`${us}s`, rows(at));
      nameClear(`${us}-skill`, view[at + CLEAR]);
    }
    const lines = sentBy(view, at) - sentBy(was.view, at);
    if (lines > 0) flyLines(`${us}s`, `${them}-meter`, lines);
    if (view[at + KOS] > was.view[at + KOS]) highlight($(`${us}-kos`));
  }
}

const SKILL_MS = 2000, hiding = {};

/** Names a hard clear beside its board for a while. Ordinary clears have no name. */
function nameClear(id, clear) {
  const rows = clear & 7;
  const names = [
    clear & AGAIN && "Back-to-back",
    clear & SPIN ? `T-spin ${["", "single", "double", "triple", "triple"][rows]}` : rows === 4 && "Four lines",
    clear & PERFECT && "Perfect clear",
  ].filter(Boolean);
  if (names.length === 0) return;
  $(id).textContent = names.join("\n");
  $(id).hidden = false;
  clearTimeout(hiding[id]);
  hiding[id] = setTimeout(() => { $(id).hidden = true; }, SKILL_MS);
}

function highlight(count) {
  count.classList.add("hot");
  setTimeout(() => count.classList.remove("hot"), 1000);
}

function playingStatus(view) {
  if (view[MATCH + CLOCK] + view[MATCH + CLOCK + 1] === 0) return "Time! Waiting for your friend to finish…";
  if (view[3]) return "Your friend's board may be wrong.";
  if (view[OURS + KNOCKED]) return "You were knocked out!";
  return view[THEIRS + KNOCKED] ? "KO! You knocked out your friend." : "";
}

/** What the banner says as [headline, detail], or nothing. */
function bannerText(phase, view, match, ourTick) {
  if (phase === "countdown") return [String(view[2]), `Game ${match[GAME]}`];
  if (phase === "playing" && ourTick < GO_TICKS) return ["GO!", ""];
  if (phase === "cut") return ["Connection lost", "Trying to get back…"];
  if (phase === "paused") return ["Paused", `Your friend lost the connection.${view[2] ? `\nThey have ${view[2]} seconds to come back.` : ""}`];
  if (phase !== "gameover") return;
  const absent = match[RESULT] === 1 ? "Your friend was away for too long" : "You were away for too long";
  const reason = ["Same KOs and same lines. Nobody scores.", "5 KOs!", "More KOs", "Same KOs, more lines sent", absent][match[REASON]];
  const score = `KOs ${view[OURS + KOS]} to ${view[THEIRS + KOS]}, lines sent ${sentBy(view, OURS)} to ${sentBy(view, THEIRS)}`;
  const headline = ["", "You win!", "You lose", "It's a tie"][match[RESULT]];
  const rematch = ["", "\nWaiting for your friend to accept…", "\nYour friend wants to play again!", ""][match[REMATCH]];
  const away = match[AWAY] ? "\nYour friend is not connected." : "";
  return [headline, `${reason}\n${score}${away || rematch}`];
}

function paintMatch(phase, view, ourTick) {
  const match = view.subarray(MATCH);
  const seconds = match[CLOCK] + 256 * match[CLOCK + 1];
  write("clock", `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`);
  $("clock").classList.toggle("short", seconds <= LAST_SECONDS);
  write("our-wins", match[OUR_WINS] + 256 * match[OUR_WINS + 1]);
  write("their-wins", match[THEIR_WINS] + 256 * match[THEIR_WINS + 1]);
  const text = bannerText(phase, view, match, ourTick);
  $("banner").hidden = !text;
  if (text) {
    write("headline", text[0]);
    write("detail", text[1]);
  }
  $("rematch").hidden = phase !== "gameover" || (match[REMATCH] & 1) === 1;
  return text;
}

function show() {
  wasm.client_view(session, buffer, BUFFER);
  const view = bytes(VIEW).slice();
  const numbers = new DataView(view.buffer);
  const phase = PHASES[view[0]];
  if (phase === "refused") return backToStart(REFUSALS[view[1]]);
  const code = codeIn(view);
  const started = ["countdown", "playing", "gameover", "left", "paused"].includes(phase) || (phase === "cut" && view[MATCH + GAME] > 0);
  if (code && location.hash !== `#${code}`) history.replaceState(null, "", `#${code}`);
  $("invite").hidden = phase !== "waiting";
  $("game").hidden = !started;
  $("clock").hidden = !started;
  $("keys").hidden = !started;
  if ($("link").value !== location.href) $("link").value = location.href;
  if (started) react(phase, view);
  const ourTick = numbers.getUint32(4, true);
  let banner;
  if (started) {
    paintSide(view, OURS, "our", settings.next);
    paintSide(view, THEIRS, "their", 1);
    banner = paintMatch(phase, view, ourTick);
  }
  const status = {
    waiting: "Waiting for your friend…",
    countdown: String(view[2]),
    playing: playingStatus(view),
    gameover: banner?.[0],
    left: "Your friend left the game.",
    cut: "The connection was lost. Trying to get back…",
    paused: "Your friend lost the connection.",
  }[phase];
  const lost = !socket && !ticket;
  $("again").hidden = !(lost || ["left", "cut", "paused"].includes(phase) || (phase === "gameover" && view[MATCH + AWAY]));
  if (lost) $("status").textContent = "The connection was lost.";
  else if (status !== undefined && $("status").textContent !== status) $("status").textContent = status;
  Object.assign(document.body.dataset, {
    phase, broken: view[3], ourTick, theirTick: numbers.getUint32(8, true),
  });
}

let last = performance.now();
function advance() {
  const now = performance.now();
  if (inRoom) {
    // A long gap between two calls means the computer slept.
    if (socket && now - Math.min(heardAt, last) > SILENT_MS) dropped();
    wasm.client_view(session, buffer, BUFFER);
    const cut = PHASES[bytes(1)[0]] === "cut";
    if (!cut) returning = false;
    if (ticket && now >= retryAt && (!socket || (cut && !returning))) {
      returning = true;
      connect(ticket);
    }
    if (socket) wasm.client_run(session, Math.round((now - last) * 1000));
    flush();
  }
  last = now;
}

function frame() {
  advance();
  if (inRoom) show();
  paintMoving();
  requestAnimationFrame(frame);
}

addEventListener("keydown", (e) => {
  const key = actionFor(e.code);
  if (!key || isOpen() || $("game").hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (!e.repeat) wasm.client_key(session, key, 1);
});
addEventListener("keyup", (e) => {
  const key = actionFor(e.code);
  if (key) wasm.client_key(session, key, 0);
});
addEventListener("blur", () => wasm.client_release(session));
$("open").onclick = () => {
  wasm.client_release(session);
  openSettings();
};
onSettings(() => {
  // A key held while its action changes would otherwise never be let go.
  wasm.client_release(session);
  wasm.client_repeat(session, settings.delay, settings.every);
  $("keys").textContent = ACTIONS.map((a) => `${a.label}: ${keyNames(a.name)}`).join(", ");
});
$("create").onclick = () => {
  const n = wasm.client_create(buffer, BUFFER);
  enter(bytes(n).slice());
};
$("join").onsubmit = (e) => {
  e.preventDefault();
  join($("code").value);
};
$("again").onclick = () => backToStart();
$("rematch").onclick = () => wasm.client_rematch(session);
$("copy").onclick = async () => {
  await navigator.clipboard.writeText($("link").value);
  $("copy").textContent = "Copied";
};
// A link opened in a tab that already shows the page changes only the address.
addEventListener("hashchange", () => {
  const code = location.hash.slice(1);
  backToStart();
  if (code) join(code);
});
$("status").textContent = "";
for (const id of ["create", "enter"]) $(id).disabled = false;
if (location.hash) {
  ticket = ticketFor(location.hash.slice(1));
  if (ticket) enter(ticket);
  else join(location.hash.slice(1));
}
requestAnimationFrame(frame);
new Worker("/ticker.js").onmessage = advance;
