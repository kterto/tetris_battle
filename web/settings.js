// What the player chose, kept in this browser only.
const STORE = "block-battle";
export const THEMES = ["slate", "daylight", "pine"];
/** Every action with its number in the WebAssembly module and its usual keys. */
export const ACTIONS = [
  { name: "left", label: "Move left", number: 1, keys: ["ArrowLeft"] },
  { name: "right", label: "Move right", number: 2, keys: ["ArrowRight"] },
  { name: "soft", label: "Move down", number: 4, keys: ["ArrowDown"] },
  { name: "hard", label: "Drop", number: 3, keys: ["Space"] },
  { name: "clockwise", label: "Turn right", number: 5, keys: ["ArrowUp", "KeyX"] },
  { name: "counter", label: "Turn left", number: 6, keys: ["KeyZ"] },
  { name: "hold", label: "Hold", number: 7, keys: ["KeyC", "ShiftLeft", "ShiftRight"] },
];
/** Delay and every are in ticks, 60 to a second. */
export const LIMITS = { volume: [0, 100], delay: [4, 20], every: [1, 6], next: [1, 5] };

const defaults = () => ({
  theme: "slate", marks: false, sound: true, volume: 60, delay: 10, every: 2, next: 5,
  keys: Object.fromEntries(ACTIONS.map((a) => [a.name, [...a.keys]])),
});

/** Takes over only what makes sense, because anything can be in storage. */
function read(text) {
  const out = defaults();
  let saved;
  try { saved = JSON.parse(text); } catch { return out; }
  if (typeof saved !== "object" || saved === null) return out;
  if (THEMES.includes(saved.theme)) out.theme = saved.theme;
  for (const name of ["marks", "sound"]) if (typeof saved[name] === "boolean") out[name] = saved[name];
  for (const [name, [low, high]] of Object.entries(LIMITS)) {
    if (Number.isInteger(saved[name]) && saved[name] >= low && saved[name] <= high) out[name] = saved[name];
  }
  const lists = ACTIONS.map((a) => saved.keys?.[a.name]);
  const all = lists.flat();
  // Every action needs a key, and no key may do two things.
  const sound = lists.every((l) => Array.isArray(l) && l.length > 0) && all.every((k) => typeof k === "string") && new Set(all).size === all.length;
  if (sound) ACTIONS.forEach((a, i) => { out.keys[a.name] = lists[i]; });
  return out;
}

function load() {
  try { return read(localStorage.getItem(STORE)); } catch { return defaults(); }
}

export const settings = load();
const listeners = [];
let numbers;

/** Calls `listener` now and after every change. */
export function onSettings(listener) {
  listeners.push(listener);
  listener(settings);
}

export function change(values) {
  Object.assign(settings, values);
  numbers = undefined;
  try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* Private windows may refuse. The choice still works now. */ }
  for (const listener of listeners) listener(settings);
}

export const reset = () => change(defaults());

/** The action number for a key, or nothing. */
export function actionFor(code) {
  numbers ??= Object.fromEntries(ACTIONS.flatMap((a) => settings.keys[a.name].map((k) => [k, a.number])));
  return numbers[code];
}

/** Gives `code` to one action. If another action used it, the two swap keys when it had no other. */
export function assign(name, code) {
  const keys = Object.fromEntries(Object.entries(settings.keys).map(([n, list]) => [n, [...list]]));
  const before = keys[name];
  for (const other of ACTIONS) {
    if (other.name === name || !keys[other.name].includes(code)) continue;
    keys[other.name] = keys[other.name].filter((k) => k !== code);
    if (keys[other.name].length === 0) keys[other.name] = before.filter((k) => k !== code);
  }
  keys[name] = [code];
  change({ keys });
}

const NAMES = {
  ArrowLeft: "Left arrow", ArrowRight: "Right arrow", ArrowUp: "Up arrow", ArrowDown: "Down arrow",
  ShiftLeft: "Left Shift", ShiftRight: "Right Shift", Space: "Space",
};
export const keyName = (code) => NAMES[code] ?? code.replace(/^(Key|Digit)/, "").replace(/([a-z])([A-Z0-9])/g, "$1 $2");
export const keyNames = (name) => {
  const names = settings.keys[name].map(keyName).join(" or ");
  return names.replace("Left Shift or Right Shift", "Shift");
};
