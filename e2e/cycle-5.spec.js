import { test, expect, body, bothPlaying, playing, grid, play, ADA_FOUR, EMPTY, GHOST } from "./game.js";
import { seeded } from "./addresses.js";

test.use({ baseURL: seeded });

const WHITE = "255,255,255", PINE = "26,48,44";
const shot = (page, name) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
const settings = async (page) => { await page.getByRole("button", { name: "Settings" }).click(); return page.getByRole("dialog"); };
const done = (page) => page.getByRole("button", { name: "Done" }).click();
const boardColor = async (page, id = "#ours") => (await grid(page, id))[199];
const leftmost = async (page) => Math.min(...(await grid(page, "#ours")).flatMap((c, i) => (c === EMPTY || c === GHOST ? [] : [i % 10])));
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("block-battle")));

/** Notes the pitch of every tone the page starts, in `window.tones`. */
const listen = (page) => page.addInitScript(() => {
  window.tones = [];
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    window.tones.push(Math.round(this.frequency.value));
    return start.apply(this, args);
  };
});
const tones = (page) => page.evaluate(() => window.tones.splice(0));

test("each player has their own theme, during play and after a reload", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  expect(await boardColor(ada)).toBe(EMPTY);
  const dialog = await settings(ada);
  await expect(dialog).toContainText("The game keeps running");
  // At once, not only when a piece happens to move.
  const repainted = await ada.evaluate(async () => {
    const look = () => ["ours", "theirs", "our-next", "their-next"].map((id) => document.getElementById(id).toDataURL());
    const before = look();
    document.querySelector("[value=daylight]").click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return look().map((now, i) => now !== before[i]);
  });
  expect(repainted).toEqual([true, true, true, true]);
  await expect.poll(() => boardColor(ada)).toBe(WHITE);
  await expect.poll(() => boardColor(ada, "#theirs")).toBe(WHITE);
  await shot(ada, "settings-daylight");
  await done(ada);
  await play(ada, "0:0 0:0");
  await shot(ada, "playing-daylight");
  expect(await boardColor(bob)).toBe(EMPTY);
  await bob.keyboard.press("Space");
  await shot(bob, "playing-slate");
  await settings(bob);
  await bob.getByLabel("Pine").check();
  await done(bob);
  await expect.poll(() => boardColor(bob)).toBe(PINE);
  await shot(bob, "playing-pine");
  expect(await boardColor(ada)).toBe(WHITE);
  await ada.goto("/");
  await expect(ada.locator("html")).toHaveAttribute("data-theme", "daylight");
  await expect(body(ada)).toHaveCSS("background-color", "rgb(230, 233, 236)");
  await shot(ada, "start-daylight");
  await settings(ada);
  await expect(ada.getByLabel("Daylight")).toBeChecked();
});

test("keys can be changed, never do two things, and are kept", async ({ visit }) => {
  const { ada } = await bothPlaying(visit);
  await expect(ada.locator("#keys")).toContainText("Hold: C or Shift");
  await settings(ada);
  const key = (label) => ada.getByRole("button", { name: `${label}: ` });
  // Escape gives up and leaves the window open.
  await key("Move left").click();
  await expect(key("Move left")).toHaveText("Press a key…");
  await ada.keyboard.press("Escape");
  await expect(key("Move left")).toHaveText("Left arrow");
  await key("Move left").click();
  await ada.keyboard.press("a");
  await expect(key("Move left")).toHaveText("A");
  // Space was the only key for dropping, so the two trade places.
  await key("Turn left").click();
  await ada.keyboard.press("Space");
  await expect(key("Turn left")).toHaveText("Space");
  await expect(key("Drop")).toHaveText("Z");
  await shot(ada, "settings-keys");
  await done(ada);
  await expect(ada.locator("#keys")).toContainText("Move left: A");
  const before = await leftmost(ada);
  await ada.keyboard.press("ArrowLeft");
  await ada.waitForTimeout(100);
  expect(await leftmost(ada)).toBe(before);
  await ada.keyboard.press("a");
  await expect.poll(() => leftmost(ada)).toBe(before - 1);
  await ada.goto("/");
  await settings(ada);
  await expect(key("Move left")).toHaveText("A");
  await ada.getByRole("button", { name: "Use the defaults" }).click();
  await expect(key("Move left")).toHaveText("Left arrow");
  await expect(key("Drop")).toHaveText("Space");
  expect((await saved(ada)).keys.left).toEqual(["ArrowLeft"]);
});

test("GO and the countdown never cover a board, and Done is always in reach", async ({ visit }) => {
  const { ada } = await bothPlaying(visit);
  await expect(ada.locator("#banner")).toBeVisible();
  const [banner, ours, theirs] = await Promise.all(["#banner", "#ours", "#theirs"].map((id) => ada.locator(id).boundingBox()));
  expect(banner.x).toBeGreaterThanOrEqual(ours.x + ours.width);
  expect(banner.x + banner.width).toBeLessThanOrEqual(theirs.x);
  await ada.setViewportSize({ width: 1100, height: 600 });
  await settings(ada);
  await expect(ada.getByRole("button", { name: "Done" })).toBeInViewport({ ratio: 1 });
});

test("game keys do nothing while the settings are open", async ({ visit }) => {
  const { ada } = await bothPlaying(visit);
  await settings(ada);
  const before = await leftmost(ada);
  await ada.locator("#close").focus();
  await ada.keyboard.press("ArrowLeft");
  await ada.waitForTimeout(100);
  expect(await leftmost(ada)).toBe(before);
  await ada.keyboard.press("Escape");
  await expect(ada.getByRole("dialog")).toBeHidden();
  await ada.keyboard.press("ArrowLeft");
  await expect.poll(() => leftmost(ada)).toBe(before - 1);
});

test("the repeat delay and speed change how a held key moves", async ({ visit }) => {
  const { ada } = await bothPlaying(visit);
  await settings(ada);
  await ada.getByLabel("Wait before it repeats").fill("20");
  await ada.getByLabel("Time between steps").fill("6");
  await expect(ada.locator("#delay-ms")).toHaveText("333 ms");
  await expect(ada.locator("#every-ms")).toHaveText("100 ms");
  await done(ada);
  const travel = async () => {
    for (let i = 0; i < 8; i++) await ada.keyboard.press("ArrowRight");
    await ada.waitForTimeout(60);
    const before = await leftmost(ada);
    await ada.keyboard.down("ArrowLeft");
    await ada.waitForTimeout(420);
    await ada.keyboard.up("ArrowLeft");
    await ada.waitForTimeout(60);
    return before - (await leftmost(ada));
  };
  // One step at once and one or two after 333 ms. The usual setting would cross the board.
  const slow = await travel();
  expect(slow).toBeGreaterThanOrEqual(1);
  expect(slow).toBeLessThanOrEqual(3);
  await settings(ada);
  await ada.getByLabel("Wait before it repeats").fill("4");
  await ada.getByLabel("Time between steps").fill("1");
  await done(ada);
  expect(await travel()).toBeGreaterThanOrEqual(5);
});

/** How many next pieces are drawn in this list. Each has its own 104 pixels. */
const nextShown = (page, id) => page.locator(id).evaluate((c) => {
  const g = c.getContext("2d");
  return Array.from({ length: Math.round(c.height / 104) }, (_, n) => g.getImageData(0, n * 104, c.width, 64).data.some((v) => v)).filter(Boolean).length;
});

test("each player chooses how many next pieces they see", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await expect.poll(() => nextShown(ada, "#our-next")).toBe(5);
  await settings(ada);
  await ada.getByLabel("Next pieces to show").fill("1");
  await expect(ada.locator("#next-count")).toHaveText("1");
  await expect.poll(() => nextShown(ada, "#our-next")).toBe(1);
  await shot(ada, "next-settings");
  await done(ada);
  await play(ada, "0:0 0:6");
  await expect.poll(() => nextShown(ada, "#our-next")).toBe(1);
  await shot(ada, "one-next-piece");
  // Nothing changes for the friend, and the choice survives a refresh.
  expect(await nextShown(bob, "#our-next")).toBe(5);
  expect(await nextShown(bob, "#their-next")).toBe(1);
  await ada.reload();
  await expect.poll(() => nextShown(ada, "#our-next")).toBe(1);
  await settings(ada);
  await ada.getByLabel("Next pieces to show").fill("3");
  await expect.poll(() => nextShown(ada, "#our-next")).toBe(3);
  await ada.getByRole("button", { name: "Use the defaults" }).click();
  await expect.poll(() => nextShown(ada, "#our-next")).toBe(5);
});

test("marks tell the pieces apart without color", async ({ visit }) => {
  const { ada } = await bothPlaying(visit);
  await play(ada, "0:0 0:3 0:6");
  const plain = await ada.locator("#our-next").evaluate((c) => c.toDataURL());
  await settings(ada);
  await ada.getByLabel("Show a mark on each piece").check();
  await done(ada);
  await expect.poll(() => ada.locator("#our-next").evaluate((c) => c.toDataURL())).not.toBe(plain);
  await shot(ada, "marks");
});

test("everything that happens has its own sound, and mute is silent", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit, {}, listen);
  // The first key wakes the sound up.
  for (const page of [ada, bob]) await page.keyboard.press("ArrowDown");
  await ada.waitForTimeout(200);
  for (const page of [ada, bob]) await tones(page);
  const heard = async (page, key) => { await page.keyboard.press(key); await page.waitForTimeout(120); return tones(page); };
  expect(await heard(bob, "ArrowLeft")).toEqual([190]);
  expect(await heard(bob, "ArrowUp")).toEqual([290]);
  expect(await heard(bob, "c")).toEqual([262, 392]);
  expect(await heard(bob, "Space")).toEqual([120]);
  await play(ada, ADA_FOUR);
  await expect.poll(async () => (await tones(bob)).filter((t) => t === 175).length).toBe(2);
  const four = await tones(ada);
  expect(four).toEqual(expect.arrayContaining([523, 659, 784, 1047, 330]));

  await ada.getByRole("button", { name: "Sound on" }).click();
  await expect(ada.getByRole("button", { name: "Sound off" })).toBeVisible();
  await tones(ada);
  expect(await heard(ada, "ArrowLeft")).toEqual([]);
  expect(await heard(ada, "Space")).toEqual([]);
  expect((await saved(ada)).sound).toBe(false);

  await tones(bob);
  for (let i = 0; i < 12 && (await bob.locator("#their-kos").innerText()) === "0"; i++) await play(bob, "0:3");
  await expect.poll(async () => (await tones(bob)).includes(220)).toBe(true);
});

/** What the moving parts have on screen in each of the next frames. */
const watchEffects = (page) => page.evaluate(() => {
  window.seen = 0;
  const canvas = document.getElementById("effects");
  const look = () => {
    if (!canvas.hidden && canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some((v) => v)) window.seen += 1;
    requestAnimationFrame(look);
  };
  look();
});

test("cleared rows and lines sent move, then everything is still again", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  for (const page of [ada, bob]) await watchEffects(page);
  await play(ada, ADA_FOUR);
  await ada.waitForTimeout(150);
  await shot(ada, "four-lines");
  for (const page of [ada, bob]) {
    await expect.poll(() => page.evaluate(() => window.seen)).toBeGreaterThan(3);
    await expect(page.locator("#effects")).toBeHidden();
  }
});

test("nothing flies for a player who asks for less motion", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await ada.emulateMedia({ reducedMotion: "reduce" });
  for (const page of [ada, bob]) await watchEffects(page);
  await play(ada, ADA_FOUR);
  await expect.poll(() => bob.evaluate(() => window.seen)).toBeGreaterThan(3);
  await expect(ada.locator("#our-sent")).toHaveText("4");
  expect(await ada.evaluate(() => window.seen)).toBe(0);
});

test("broken saved settings fall back to the defaults, one by one", async ({ visit }) => {
  const page = await visit();
  const load = async (value) => {
    await page.evaluate((v) => localStorage.setItem("block-battle", v), typeof value === "string" ? value : JSON.stringify(value));
    await page.reload();
    await settings(page);
  };
  for (const junk of ["{", "null", "7", '{"theme":"toString","keys":{"left":[]},"delay":"x","next":0,"volume":1e9,"sound":"yes"}', '{"keys":{"left":"ab"}}']) {
    await load(junk);
    await expect(page.getByLabel("Slate")).toBeChecked();
    await expect(page.getByRole("button", { name: "Move left: Left arrow" })).toBeVisible();
    await expect(page.getByLabel("Volume")).toHaveValue("60");
    await expect(page.getByRole("button", { name: "Sound on", includeHidden: true })).toBeAttached();
  }
  await load({ theme: "pine", delay: 999 });
  await expect(page.getByLabel("Pine")).toBeChecked();
  await expect(page.getByLabel("Wait before it repeats")).toHaveValue("10");
});

test("the page has an icon", async ({ visit }) => {
  const page = await visit();
  const icon = await page.request.get(await page.locator("link[rel=icon]").getAttribute("href"));
  expect(icon.status()).toBe(200);
  expect(icon.headers()["content-type"]).toBe("image/svg+xml");
  await shot(page, "start-slate");
});

test("text and pieces stand out in every theme", async ({ visit }) => {
  const page = await visit();
  const weak = await page.evaluate(() => {
    const out = [];
    const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    for (const theme of ["slate", "daylight", "pine"]) {
      document.documentElement.dataset.theme = theme;
      const css = getComputedStyle(document.documentElement);
      const need = (a, b, least) => {
        const [x, y] = [a, b].map((n) => light(css.getPropertyValue(`--${n}`).trim())).sort((p, q) => q - p);
        const ratio = (x + 0.05) / (y + 0.05);
        if (ratio < least) out.push(`${theme}: ${a} on ${b} is ${ratio.toFixed(2)}, needs ${least}`);
      };
      for (const text of ["ink", "soft", "hot"]) need(text, "page", 4.5);
      for (let i = 1; i <= 7; i++) { need(`piece-${i}`, "board", 3); need("mark", `piece-${i}`, 3); }
      need("garbage", "board", 3);
      need("bomb", "ink", 3);
    }
    return out;
  });
  expect(weak).toEqual([]);
});
