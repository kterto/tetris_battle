import { test, expect, body, bothPlaying, grid } from "./game.js";

// This server deals the same pieces in every game (TEST_SEED in playwright.config.js), so moves can be scripted.
test.use({ baseURL: "http://127.0.0.1:8124" });

const GARBAGE = "141,149,156", BOMB = "255,224,102";

/** Plays "turns:left column of the piece's box" for each piece. A leading "h" holds first. */
const play = (page, script) => page.evaluate(async (moves) => {
  const press = (code) => { for (const t of ["keydown", "keyup"]) dispatchEvent(new KeyboardEvent(t, { code })); };
  for (const move of moves) {
    const [, hold, turns, column] = move.match(/^(h?)(\d):(-?\d)$/);
    if (hold) press("KeyC");
    for (let i = 0; i < Number(turns); i++) press("ArrowUp");
    const by = Number(column) - 3;
    for (let i = 0; i < Math.abs(by); i++) press(by < 0 ? "ArrowLeft" : "ArrowRight");
    press("Space");
  }
  // Return once the screen shows the result.
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}, script.split(" "));

/** Fills the left nine columns four high, then drops a long piece down the last one. */
const ADA_FOUR = "0:0 0:0 3:7 0:-1 h0:3 3:5 h0:4 1:6 2:2 h1:7";
const BOB_FOUR = "0:0 0:-1 0:3 h0:6 3:7 0:3 h0:5 2:3 2:0 h1:7";

const garbageRows = async (page, id) => {
  const cells = await grid(page, id);
  return Array.from({ length: 20 }, (_, y) => cells.slice(y * 10, y * 10 + 10))
    .filter((row) => row.filter((c) => c === BOMB).length === 1 && row.filter((c) => c === GARBAGE).length === 9).length;
};
/** Is block number `line` of our own garbage meter lit? */
const meterLit = (page, line = 1) => page.locator("#our-meter").evaluate((c, n) => c.getContext("2d").getImageData(8, 600 - n * 30 + 15, 1, 1).data[3] > 0, line);
const inStep = async (page) => { await expect(body(page)).toHaveAttribute("data-broken", "0"); await expect(body(page)).toHaveAttribute("data-phase", "playing"); };

test("a four-line clear puts exactly 4 bomb rows on the friend's board", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await play(ada, ADA_FOUR);
  await expect(ada.locator("#our-sent")).toHaveText("4");
  await expect(bob.locator("#their-sent")).toHaveText("4");
  await expect.poll(() => meterLit(bob, 4)).toBe(true);
  expect(await meterLit(bob, 5)).toBe(false);
  expect(await garbageRows(bob, "#ours")).toBe(0);
  await bob.screenshot({ path: test.info().outputPath("bob-warned.png") });
  await play(bob, "0:3");
  await expect.poll(() => garbageRows(bob, "#ours")).toBe(4);
  await expect.poll(() => garbageRows(ada, "#theirs")).toBe(4);
  // A piece beside the bombs changes nothing.
  await play(bob, "0:5");
  expect(await garbageRows(bob, "#ours")).toBe(4);
  await ada.screenshot({ path: test.info().outputPath("ada-attacked.png") });
  await bob.screenshot({ path: test.info().outputPath("bob-buried.png") });
  for (const page of [ada, bob]) await inStep(page);
});

test("a combo with a bomb clear in the middle sends exactly what the table says", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await play(ada, ADA_FOUR);
  await expect(bob.locator("#their-sent")).toHaveText("4");
  // The first piece brings the garbage up. Then: a bomb row, a bomb row, an ordinary row. That is 0, 1 and 1.
  await play(bob, "0:2 0:-1");
  await expect.poll(() => garbageRows(bob, "#ours")).toBe(3);
  await expect(bob.locator("#our-sent")).toHaveText("0");
  await play(bob, "0:5");
  await expect.poll(() => garbageRows(bob, "#ours")).toBe(2);
  await expect(bob.locator("#our-sent")).toHaveText("1");
  await play(bob, "1:7");
  await expect(bob.locator("#our-sent")).toHaveText("2");
  await expect(ada.locator("#their-sent")).toHaveText("2");
  expect(await garbageRows(bob, "#ours")).toBe(2);
  await play(ada, "0:3");
  await expect.poll(() => garbageRows(ada, "#ours")).toBe(2);
  await expect.poll(() => garbageRows(bob, "#theirs")).toBe(2);
  for (const page of [ada, bob]) await inStep(page);
});

test("a four-line clear cancels a waiting attack of four", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  const pieces = BOB_FOUR.split(" ");
  await play(bob, pieces.slice(0, -1).join(" "));
  await play(ada, ADA_FOUR);
  await expect.poll(() => meterLit(bob)).toBe(true);
  await play(bob, pieces.at(-1));
  await expect.poll(() => meterLit(bob)).toBe(false);
  await play(bob, "0:3");
  await expect(ada.locator("#our-sent")).toHaveText("4");
  await expect(bob.locator("#our-sent")).toHaveText("0");
  expect(await garbageRows(bob, "#ours")).toBe(0);
  for (const page of [ada, bob]) await inStep(page);
});

test("a KO shows on both screens, counts once, and the friend plays on", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await play(bob, "0:3 0:3 0:3 0:3 0:3 0:3");
  await play(ada, ADA_FOUR);
  await expect.poll(() => meterLit(bob)).toBe(true);
  for (let i = 0; i < 12 && (await bob.locator("#their-kos").innerText()) === "0"; i++) await play(bob, "0:3");
  await expect(bob.getByRole("status")).toHaveText("You were knocked out!");
  await expect(ada.getByRole("status")).toHaveText("KO! You knocked out your friend.");
  await Promise.all([
    ada.screenshot({ path: test.info().outputPath("ada-scores.png") }),
    bob.screenshot({ path: test.info().outputPath("bob-knocked-out.png") }),
  ]);
  await expect(ada.locator("#our-kos")).toHaveText("1");
  await expect(bob.getByRole("status")).toHaveText("");
  await expect(ada.getByRole("status")).toHaveText("");
  expect(await garbageRows(bob, "#ours")).toBe(0);
  const settled = async (page, id) => (await grid(page, id)).slice(100).filter((c) => c !== "38,41,44" && c !== "27,29,31").length;
  const before = await settled(bob, "#ours");
  await play(bob, "0:0");
  await expect.poll(() => settled(bob, "#ours")).toBeGreaterThan(before);
  await expect.poll(async () => (await settled(ada, "#theirs")) === (await settled(bob, "#ours"))).toBe(true);
  await bob.screenshot({ path: test.info().outputPath("bob-plays-on.png") });
  await expect(ada.locator("#our-kos")).toHaveText("1");
  await expect(ada.locator("#their-kos")).toHaveText("0");
  for (const page of [ada, bob]) await inStep(page);
});

const ATTACKED = 6, PLAYED = 3;
const LATE = "The game stopped because one player was out of contact for 10 seconds.";
const shrink = (message) => {
  const changed = Buffer.from(message);
  if (changed[0] === ATTACKED) changed.writeUInt16LE(1, 1);
  return changed;
};
let silent = false;
const cheats = [
  { name: "hides an attack", tamper: { toPage: (m) => (m[0] === ATTACKED ? null : m) }, ends: LATE },
  { name: "shrinks an attack", tamper: { toPage: shrink }, ends: "Your friend left the game." },
  { name: "goes silent when attacked", tamper: { toPage: (m) => { silent ||= m[0] === ATTACKED; return m; }, toServer: (m) => (silent && m[0] === PLAYED ? null : m) }, ends: LATE },
];
for (const { name, tamper, ends } of cheats) {
  test(`a tampered client that ${name} is stopped by the server`, async ({ visit }) => {
    const { ada, bob } = await bothPlaying(visit, tamper);
    await play(ada, ADA_FOUR);
    await expect(ada.getByRole("status")).toHaveText(ends, { timeout: 13_000 });
    await expect(body(bob)).toHaveAttribute("data-phase", "refused");
  });
}

test("an honest game survives a 5-second stall in the middle of an attack", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  bob.stall(5000);
  await play(ada, ADA_FOUR);
  await expect(ada.locator("#our-sent")).toHaveText("4");
  await play(bob, "0:0");
  const tick = async (page, name) => Number(await body(page).getAttribute(name));
  await ada.waitForTimeout(3000);
  expect(await meterLit(bob)).toBe(false);
  await expect.poll(() => meterLit(bob), { timeout: 6000 }).toBe(true);
  await play(bob, "0:3");
  await expect.poll(() => garbageRows(bob, "#ours")).toBe(4);
  await expect.poll(() => garbageRows(ada, "#theirs")).toBe(4);
  await expect.poll(async () => (await tick(bob, "data-our-tick")) - (await tick(ada, "data-their-tick"))).toBeLessThan(60);
  for (const page of [ada, bob]) await inStep(page);
});
