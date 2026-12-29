import { test, expect, body, image, startGame, playing } from "./game.js";

const EMPTY = "38,41,44", GHOST = "27,29,31", SQUARE = "255,212,59";

/** The colour in the middle of each of the 200 squares, read from the screen. */
const grid = (page, id) => page.locator(id).evaluate((canvas) => {
  const g = canvas.getContext("2d");
  return Array.from({ length: 200 }, (_, i) => [...g.getImageData((i % 10) * 30 + 15, Math.floor(i / 10) * 30 + 15, 1, 1).data.slice(0, 3)].join());
});
const filled = (cells) => cells.flatMap((c, i) => (c === EMPTY || c === GHOST ? [] : [i]));
const columns = (cells) => filled(cells).map((i) => i % 10);

async function bothPlaying(visit) {
  const { ada, bob } = await startGame(visit);
  await Promise.all([playing(ada), playing(bob)]);
  return { ada, bob };
}

/** Brings the piece fully into view, and swaps out the square, which looks the same turned. */
async function showPiece(page) {
  if ((await grid(page, "#ours")).includes(SQUARE)) await page.keyboard.press("c");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await expect.poll(async () => filled(await grid(page, "#ours")).length).toBe(4);
}

test("up turns the piece, and Z turns it back", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await showPiece(ada);
  const shape = async (page, id) => {
    const at = filled(await grid(page, id));
    const x = Math.min(...at.map((i) => i % 10)), y = Math.min(...at.map((i) => Math.floor(i / 10)));
    return at.map((i) => `${(i % 10) - x},${Math.floor(i / 10) - y}`).join(" ");
  };
  const flat = await shape(ada, "#ours");
  await ada.keyboard.press("ArrowUp");
  await expect.poll(() => shape(ada, "#ours")).not.toBe(flat);
  const turned = await shape(ada, "#ours");
  await expect.poll(() => shape(bob, "#theirs")).toBe(turned);
  await ada.keyboard.press("z");
  await expect.poll(() => shape(ada, "#ours")).toBe(flat);
});

test("hold sets a piece aside, and both players see it", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  const empty = await image(ada, "#our-hold");
  const next = await image(ada, "#our-next");
  await ada.keyboard.press("c");
  await expect.poll(() => image(ada, "#our-hold")).not.toBe(empty);
  await expect.poll(() => image(ada, "#our-next")).not.toBe(next);
  await expect.poll(async () => (await image(bob, "#their-hold")) === (await image(ada, "#our-hold"))).toBe(true);
});

test("a held arrow carries the piece to the wall", async ({ visit }) => {
  const { ada } = await bothPlaying(visit);
  await showPiece(ada);
  await ada.keyboard.down("ArrowLeft");
  await expect.poll(async () => Math.min(...columns(await grid(ada, "#ours")))).toBe(0);
  await ada.keyboard.up("ArrowLeft");
  await ada.keyboard.down("ArrowRight");
  await expect.poll(async () => Math.max(...columns(await grid(ada, "#ours")))).toBe(9);
  await ada.keyboard.up("ArrowRight");
});

/** Plays by looking at the ghost for every turn and column, until a drop removes a row. */
const playUntilClear = (page) => page.evaluate(async ([EMPTY, GHOST]) => {
  const canvas = document.querySelector("#ours");
  const g = canvas.getContext("2d", { willReadFrequently: true });
  const painted = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const press = (code) => { for (const t of ["keydown", "keyup"]) dispatchEvent(new KeyboardEvent(t, { code })); };
  const read = () => {
    const { data } = g.getImageData(0, 0, 300, 600);
    return Array.from({ length: 200 }, (_, i) => {
      const p = ((Math.floor(i / 10) * 30 + 15) * 300 + (i % 10) * 30 + 15) * 4;
      const c = `${data[p]},${data[p + 1]},${data[p + 2]}`;
      return c === EMPTY ? 0 : c === GHOST ? 2 : 1;
    });
  };
  const home = () => { for (let i = 0; i < 10; i++) press("ArrowLeft"); };
  const cost = (cells) => {
    let total = 0;
    for (let x = 0; x < 10; x++) {
      let covered = false;
      for (let y = 6; y < 20; y++) {
        const c = cells[y * 10 + x];
        if (c) { covered = true; if (c === 2) total += 20 - y; } else if (covered) total += 12;
      }
    }
    return total;
  };
  for (let drops = 1; drops <= 40; drops++) {
    let best = { cost: Infinity };
    for (let turn = 0; turn < 4; turn++) {
      home();
      let seen = "";
      for (let right = 0; right < 10; right++) {
        await painted();
        const cells = read();
        const ghost = cells.map((c, i) => (c === 2 ? i : "")).join("");
        if (ghost === seen) break;
        seen = ghost;
        const now = cost(cells);
        if (cells.filter((c) => c === 2).length === 4 && now < best.cost) best = { cost: now, turn, right };
        press("ArrowRight");
      }
      press("ArrowUp");
    }
    for (let i = 0; i < (best.turn ?? 0); i++) press("ArrowUp");
    home();
    for (let i = 0; i < (best.right ?? 0); i++) press("ArrowRight");
    await painted();
    const before = read().slice(80).filter((c) => c === 1).length;
    press("Space");
    await painted();
    if (read().slice(80).filter((c) => c === 1).length < before) return drops;
  }
  return 0;
}, [EMPTY, GHOST]);

test("a full row disappears on both screens", async ({ visit }) => {
  test.setTimeout(60_000);
  const { ada, bob } = await bothPlaying(visit);
  expect(await playUntilClear(ada)).toBeGreaterThan(0);
  const settled = async (page, id) => filled(await grid(page, id)).filter((i) => i >= 80).join();
  const mine = await settled(ada, "#ours");
  await expect.poll(() => settled(bob, "#theirs")).toBe(mine);
  await ada.screenshot({ path: test.info().outputPath("ada-cleared.png") });
  await bob.screenshot({ path: test.info().outputPath("bob-cleared.png") });
});

test("two full games with every key end the same on both screens", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  const keys = ["ArrowLeft", "ArrowUp", "ArrowDown", "Space", "c", "ArrowRight", "z", "x", "Space", "ArrowRight", "Shift", "Space"];
  const playOut = async (page, start) => {
    for (let i = start; i < 400; i++) {
      await page.keyboard.press(keys[i % keys.length]);
      if (i % 20 === 0 && /full/.test(await page.getByRole("status").innerText())) return;
    }
  };
  await Promise.all([playOut(ada, 0), playOut(bob, 5)]);
  for (const page of [ada, bob]) await expect(page.getByRole("status")).toHaveText("Both boards are full.");
  expect(await image(bob, "#theirs")).toBe(await image(ada, "#ours"));
  expect(await image(ada, "#theirs")).toBe(await image(bob, "#ours"));
  for (const page of [ada, bob]) await expect(body(page)).toHaveAttribute("data-broken", "0");
});
