import { test, expect, body, bothPlaying, grid } from "./game.js";

// This server deals the same pieces in every game (TEST_SEED in playwright.config.js), so moves can be scripted.
test.use({ baseURL: "http://127.0.0.1:8124" });

const GARBAGE = "141,149,156", BOMB = "255,224,102";

/** Plays "turns:left column of the piece's box" for each piece. A leading "h" holds first. */
const play = (page, script) => page.evaluate((moves) => {
  const press = (code) => { for (const t of ["keydown", "keyup"]) dispatchEvent(new KeyboardEvent(t, { code })); };
  for (const move of moves) {
    const [, hold, turns, column] = move.match(/^(h?)(\d):(-?\d)$/);
    if (hold) press("KeyC");
    for (let i = 0; i < Number(turns); i++) press("ArrowUp");
    const by = Number(column) - 3;
    for (let i = 0; i < Math.abs(by); i++) press(by < 0 ? "ArrowLeft" : "ArrowRight");
    press("Space");
  }
}, script.split(" "));

/** Fills the left nine columns four high, then drops a long piece down the last one. */
const ADA_FOUR = "0:0 0:0 3:7 0:-1 h0:3 3:5 h0:4 1:6 2:2 h1:7";
const BOB_FOUR = "0:0 0:-1 0:3 h0:6 3:7 0:3 h0:5 2:3 2:0 h1:7";

const garbageRows = async (page, id) => {
  const cells = await grid(page, id);
  return Array.from({ length: 20 }, (_, y) => cells.slice(y * 10, y * 10 + 10))
    .filter((row) => row.filter((c) => c === BOMB).length === 1 && row.filter((c) => c === GARBAGE).length === 9).length;
};
const inStep = async (page) => { await expect(body(page)).toHaveAttribute("data-broken", "0"); await expect(body(page)).toHaveAttribute("data-phase", "playing"); };

test("a four-line clear puts exactly 4 bomb rows on the friend's board", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await play(ada, ADA_FOUR);
  await expect(ada.locator("#our-sent")).toHaveText("4");
  await expect(bob.locator("#their-sent")).toHaveText("4");
  await expect.poll(() => bob.evaluate(() => document.querySelector("#our-meter").getContext("2d").getImageData(8, 480 + 15, 1, 1).data[0])).toBe(240);
  expect(await garbageRows(bob, "#ours")).toBe(0);
  await bob.screenshot({ path: test.info().outputPath("bob-warned.png") });
  await play(bob, "0:3");
  await expect.poll(() => garbageRows(bob, "#ours")).toBe(4);
  await expect.poll(() => garbageRows(ada, "#theirs")).toBe(4);
  await play(bob, "0:0");
  expect(await garbageRows(bob, "#ours")).toBe(4);
  await ada.screenshot({ path: test.info().outputPath("ada-attacked.png") });
  await bob.screenshot({ path: test.info().outputPath("bob-buried.png") });
  for (const page of [ada, bob]) await inStep(page);
});
