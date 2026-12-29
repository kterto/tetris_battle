// Short tones, made here so there is nothing to download.
import { settings } from "./settings.js";

let context, volume;

/** Browsers allow sound only after a key or a click, so every one of those tries. */
function wake() {
  if (!settings.sound) return;
  context ??= new AudioContext();
  if (context.state === "suspended") context.resume();
}
for (const event of ["pointerdown", "keydown"]) addEventListener(event, wake, { capture: true });

/** [pitch in Hz, start in seconds, length, loudness, pitch at the end] */
const SOUNDS = {
  moved: [[190, 0, 0.03, 0.12]],
  turned: [[290, 0, 0.04, 0.16]],
  held: [[262, 0, 0.05, 0.2], [392, 0.05, 0.07, 0.2]],
  landed: [[120, 0, 0.08, 0.45, 70]],
  cleared1: [[523, 0, 0.12, 0.3]],
  cleared2: [[523, 0, 0.1, 0.3], [659, 0.06, 0.14, 0.3]],
  cleared3: [[523, 0, 0.1, 0.3], [659, 0.06, 0.1, 0.3], [784, 0.12, 0.16, 0.3]],
  cleared4: [[523, 0, 0.1, 0.32], [659, 0.06, 0.1, 0.32], [784, 0.12, 0.1, 0.32], [1047, 0.18, 0.28, 0.32]],
  sent: [[330, 0.1, 0.2, 0.22, 880]],
  hit: [[175, 0, 0.09, 0.4], [175, 0.13, 0.09, 0.4]],
  knocked: [[220, 0, 0.5, 0.5, 55]],
  scored: [[392, 0, 0.1, 0.35], [587, 0.1, 0.1, 0.35], [784, 0.2, 0.25, 0.35]],
  count: [[440, 0, 0.09, 0.3]],
  go: [[880, 0, 0.25, 0.3]],
  hurry: [[660, 0, 0.04, 0.2]],
  won: [[523, 0, 0.14, 0.35], [659, 0.14, 0.14, 0.35], [784, 0.28, 0.14, 0.35], [1047, 0.42, 0.4, 0.35]],
  lost: [[392, 0, 0.18, 0.35], [330, 0.18, 0.18, 0.35], [262, 0.36, 0.4, 0.35]],
  tied: [[392, 0, 0.16, 0.35], [392, 0.22, 0.3, 0.35]],
};

export function sound(name) {
  if (!settings.sound || settings.volume === 0 || context?.state !== "running") return;
  volume ??= new GainNode(context);
  volume.connect(context.destination);
  volume.gain.value = (settings.volume / 100) ** 2;
  for (const [pitch, start, length, loudness, end = pitch] of SOUNDS[name]) {
    const from = context.currentTime + start, to = from + length;
    const tone = new OscillatorNode(context, { type: "triangle", frequency: pitch });
    const shape = new GainNode(context, { gain: 0 });
    tone.frequency.setValueAtTime(pitch, from);
    tone.frequency.exponentialRampToValueAtTime(end, to);
    // Fading in and out avoids clicks.
    shape.gain.setValueAtTime(0, from);
    shape.gain.linearRampToValueAtTime(loudness, from + 0.004);
    shape.gain.exponentialRampToValueAtTime(0.001, to);
    tone.connect(shape).connect(volume);
    tone.start(from);
    tone.stop(to);
  }
}
