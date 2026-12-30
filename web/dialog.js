// The settings window.
import { ACTIONS, assign, change, keyNames, onSettings, reset, settings } from "./settings.js";

const $ = (id) => document.getElementById(id);
const dialog = $("settings");
/** The action waiting for its new key, if any. */
let waiting;

const buttons = Object.fromEntries(ACTIONS.map(({ name, label }) => {
  const button = Object.assign(document.createElement("button"), { type: "button", id: `key-${name}` });
  const row = Object.assign(document.createElement("div"), { className: "row" });
  row.append(Object.assign(document.createElement("span"), { textContent: label }), button);
  $("bindings").append(row);
  button.onclick = () => { waiting = waiting === name ? undefined : name; show(); };
  return [name, button];
}));

const RANGES = ["volume", "delay", "every", "next"];
const ms = (ticks) => `${Math.round((ticks * 1000) / 60)} ms`;

function show() {
  document.querySelector(`#themes [value="${settings.theme}"]`).checked = true;
  $("marks").checked = settings.marks;
  for (const id of RANGES) $(id).value = settings[id];
  $("delay-ms").textContent = ms(settings.delay);
  $("every-ms").textContent = ms(settings.every);
  $("next-count").textContent = settings.next;
  for (const { name, label } of ACTIONS) {
    buttons[name].textContent = waiting === name ? "Press a key…" : keyNames(name);
    buttons[name].setAttribute("aria-label", `${label}: ${buttons[name].textContent}`);
    buttons[name].setAttribute("aria-pressed", waiting === name);
  }
  $("mute").textContent = settings.sound ? "Sound on" : "Sound off";
}
onSettings(show);

// First in line, so a key being chosen does nothing else. Escape gives up.
addEventListener("keydown", (e) => {
  if (!waiting) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.code && !["Escape", "Tab"].includes(e.code)) assign(waiting, e.code);
  waiting = undefined;
  show();
}, { capture: true });

$("themes").onchange = (e) => change({ theme: e.target.value });
$("marks").onchange = (e) => change({ marks: e.target.checked });
for (const id of RANGES) $(id).oninput = (e) => change({ [id]: Number(e.target.value) });
$("mute").onclick = () => change({ sound: !settings.sound });
$("reset").onclick = () => { waiting = undefined; reset(); };
$("close").onclick = () => dialog.close();
dialog.onclose = () => { waiting = undefined; show(); };

export const isOpen = () => dialog.open;

export function openSettings() {
  $("running").hidden = $("game").hidden;
  dialog.showModal();
}
