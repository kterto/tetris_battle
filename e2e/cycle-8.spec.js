import { test, expect, body, grid, play, playing, startGame, bothPlaying, ADA_FOUR, EMPTY, GHOST } from "./game.js";
import { seeded, short } from "./addresses.js";

test.use({ baseURL: seeded });

const phase = (page, name, timeout = 10_000) => expect(body(page)).toHaveAttribute("data-phase", name, { timeout });
const headline = (page) => page.locator("#headline");
const detail = (page) => page.locator("#detail");
const shot = (page, name) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
const tick = async (page, name = "data-our-tick") => Number(await body(page).getAttribute(name));
/** The lower squares that hold a piece, which a falling piece or its ghost does not reach in these tests. */
const settled = async (page, id) => (await grid(page, id)).slice(120).map((c) => (c === EMPTY || c === GHOST ? "." : c)).join(" ");

/** Both screens show the same two boards, and no hash ever failed to match. */
async function inStep(ada, bob) {
  for (const page of [ada, bob]) await expect(body(page)).toHaveAttribute("data-broken", "0");
  for (const [one, other] of [[ada, bob], [bob, ada]]) {
    await expect.poll(async () => (await settled(one, "#ours")) === (await settled(other, "#theirs")), { timeout: 8000 }).toBe(true);
  }
}

test("a refresh during play pauses the game, brings both boards back, and play goes on", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await play(bob, "0:0 0:6 1:3");
  await play(ada, ADA_FOUR);
  await expect(ada.locator("#our-sent")).toHaveText("4");
  await play(bob, "0:0");
  await inStep(ada, bob);
  const before = [await settled(bob, "#ours"), await settled(bob, "#theirs")];
  const at = await tick(bob);
  await bob.reload();
  await phase(ada, "countdown");
  await phase(bob, "countdown");
  await shot(bob, "bob-refreshed");
  expect([await settled(bob, "#ours"), await settled(bob, "#theirs")]).toEqual(before);
  // The clock stood still. What was on its way, about a tenth of a second, is lost, and a few ticks pass before the refresh.
  expect(await tick(bob)).toBeGreaterThan(at - 15);
  expect(await tick(bob)).toBeLessThan(at + 60);
  await expect(bob.locator("#their-sent")).toHaveText("4");
  await Promise.all([playing(ada), playing(bob)]);
  await play(bob, "0:3");
  await play(ada, "0:0");
  await inStep(ada, bob);
  expect(await settled(bob, "#ours")).not.toBe(before[0]);
});

test("ten seconds offline: the friend waits, and the player comes back by themselves", async ({ visit }) => {
  test.setTimeout(60_000);
  const { ada, bob } = await bothPlaying(visit);
  await play(bob, "0:0 0:6");
  await inStep(ada, bob);
  // Ada's page notes every tick and message it shows while it waits.
  await ada.evaluate(() => {
    const seen = window.whilePaused = { ticks: new Set(), words: new Set(), from: 0, to: 0 };
    setInterval(() => {
      if (document.body.dataset.phase !== "paused") return;
      seen.from ||= Date.now();
      seen.to = Date.now();
      seen.ticks.add(document.body.dataset.ourTick);
      seen.words.add(document.getElementById("detail").textContent);
    }, 20);
  });
  await bob.offline(10_000);
  await phase(ada, "paused");
  await expect(headline(bob)).toHaveText("Connection lost");
  await expect(detail(ada)).toHaveText(/^Your friend lost the connection\.\nThey have \d+ seconds to come back\.$/);
  await expect(ada.getByRole("button", { name: "Back to the start" })).toBeVisible();
  await Promise.all([shot(ada, "ada-waits"), shot(bob, "bob-is-cut-off")]);
  await Promise.all([phase(ada, "playing", 25_000), phase(bob, "playing", 25_000)]);
  const waited = await ada.evaluate(() => ({ ticks: whilePaused.ticks.size, ms: whilePaused.to - whilePaused.from, words: [...whilePaused.words].join() }));
  expect(waited.ticks).toBe(1);
  expect(waited.ms).toBeGreaterThan(9000);
  for (const left of [30, 25, 21]) expect(waited.words).toContain(`They have ${left} seconds`);
  await play(bob, "0:3");
  await inStep(ada, bob);
});

test("more than thirty seconds offline loses that game, not the match", async ({ visit }) => {
  test.setTimeout(90_000);
  const { ada, bob } = await bothPlaying(visit);
  await bob.offline(34_000);
  await phase(ada, "gameover", 35_000);
  await expect(headline(ada)).toHaveText("You win!");
  await expect(detail(ada)).toContainText("Your friend was away for too long");
  await expect(detail(ada)).toContainText("Your friend is not connected.");
  await shot(ada, "ada-wins");
  await phase(bob, "gameover", 15_000);
  await expect(headline(bob)).toHaveText("You lose");
  await expect(detail(bob)).toContainText("You were away for too long");
  await shot(bob, "bob-lost");
  await expect(detail(ada)).not.toContainText("not connected");
  await expect(ada.locator("#our-wins")).toHaveText("1");
  await expect(bob.locator("#their-wins")).toHaveText("1");
  for (const page of [ada, bob]) await page.getByRole("button", { name: "Play again" }).click();
  await Promise.all([playing(ada), playing(bob)]);
  await play(ada, ADA_FOUR);
  await expect(bob.locator("#their-sent")).toHaveText("4");
  await inStep(ada, bob);
});

test("moves made while the connection was already dead are kept", async ({ visit }) => {
  test.setTimeout(60_000);
  const { ada, bob } = await bothPlaying(visit);
  await play(bob, "0:0");
  await inStep(ada, bob);
  const known = await settled(ada, "#theirs");
  bob.deaf(8000);
  await play(bob, "0:6 0:0 2:4");
  const made = await settled(bob, "#ours");
  await phase(bob, "cut");
  expect(await settled(ada, "#theirs")).toBe(known);
  await Promise.all([phase(ada, "countdown", 20_000), phase(bob, "countdown", 20_000)]);
  await expect.poll(() => settled(ada, "#theirs")).toBe(made);
  expect(await settled(bob, "#ours")).toBe(made);
  await Promise.all([playing(ada), playing(bob)]);
  await inStep(ada, bob);
});

test("the link alone does not take the seat of a player who is away", async ({ visit }) => {
  test.setTimeout(60_000);
  const { ada, bob, link } = await startGame(visit);
  await Promise.all([playing(ada), playing(bob)]);
  await bob.offline(6000);
  await phase(ada, "paused");
  const stranger = await visit(link);
  await expect(stranger.getByRole("status")).toHaveText("That room is full.");
  await Promise.all([phase(ada, "playing", 20_000), phase(bob, "playing", 20_000)]);
  await inStep(ada, bob);
});

test("a refresh while waiting for the friend keeps the room", async ({ visit }) => {
  const ada = await visit();
  await ada.getByRole("button", { name: "Create a room" }).click();
  await expect(ada.getByLabel("Room link")).toHaveValue(/#[A-Z2-9]{6}$/);
  const link = await ada.getByLabel("Room link").inputValue();
  await ada.reload();
  await phase(ada, "waiting");
  await expect(ada.getByLabel("Room link")).toHaveValue(link);
  const bob = await visit(link);
  await Promise.all([playing(ada), playing(bob)]);
});

test("the same seat in a second tab moves there, and the first tab says so", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await play(bob, "0:0");
  await inStep(ada, bob);
  // What duplicating a tab does: the new one starts with a copy of the storage.
  const seat = await bob.evaluate(() => sessionStorage.getItem("seat"));
  const second = await bob.context().newPage();
  await second.addInitScript((s) => sessionStorage.setItem("seat", s), seat);
  await second.goto(bob.url());
  await expect(bob.getByRole("status")).toHaveText("This game is open in another tab.");
  await Promise.all([playing(ada), playing(second)]);
  await inStep(ada, second);
  await bob.waitForTimeout(2500);
  await phase(second, "playing");
  await phase(bob, "idle");
});

test("two tabs of one browser can still play each other", async ({ visit }) => {
  const ada = await visit();
  await ada.getByRole("button", { name: "Create a room" }).click();
  await expect(ada.getByLabel("Room link")).toHaveValue(/#[A-Z2-9]{6}$/);
  const bob = await ada.context().newPage();
  await bob.goto(await ada.getByLabel("Room link").inputValue());
  await Promise.all([playing(ada), playing(bob)]);
  // This tab's connection has no simulated network in between.
  await bob.evaluate(() => { location.hash = ""; });
  await expect(ada.getByRole("status")).toHaveText("Your friend left the game.", { timeout: 1500 });
});

test("a player who gives up waiting ends the game for both", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await bob.offline(3000);
  await phase(ada, "paused");
  await ada.getByRole("button", { name: "Back to the start" }).click();
  await phase(ada, "idle");
  await expect(bob.getByRole("status")).toHaveText("That room does not exist.", { timeout: 10_000 });
});

test("leaving on purpose tells the friend at once", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await bob.evaluate(() => { location.hash = ""; });
  await expect(ada.getByRole("status")).toHaveText("Your friend left the game.", { timeout: 1500 });
  await phase(bob, "idle");
});

test("a computer that slept comes back to the game where it was", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await play(bob, "0:0");
  await inStep(ada, bob);
  const at = await tick(bob);
  // Ten minutes pass between two frames.
  await bob.evaluate(() => { const real = performance.now.bind(performance); performance.now = () => real() + 600_000; });
  await phase(bob, "countdown");
  expect(await tick(bob)).toBeLessThan(at + 120);
  await Promise.all([playing(ada), playing(bob)]);
  await inStep(ada, bob);
});

test("both players refresh at the same time", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await play(ada, "0:0");
  await play(bob, "0:6");
  await inStep(ada, bob);
  await Promise.all([ada.reload(), bob.reload()]);
  await Promise.all([playing(ada), playing(bob)]);
  await inStep(ada, bob);
  expect(await settled(ada, "#ours")).toContain(",");
});

test("a keyboard flood before a refresh does not lose the game", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await bob.evaluate(() => {
    for (let i = 0; i < 1500; i++) for (const t of ["keydown", "keyup"]) dispatchEvent(new KeyboardEvent(t, { code: i % 2 ? "ArrowLeft" : "ArrowRight" }));
  });
  await play(bob, "0:0");
  await inStep(ada, bob);
  await bob.reload();
  await Promise.all([phase(ada, "countdown"), phase(bob, "countdown")]);
  await Promise.all([playing(ada), playing(bob)]);
  await inStep(ada, bob);
});

test.describe("with twelve-second games", () => {
  test.use({ baseURL: short });

  test("a refresh after the game keeps the result and the games won", async ({ visit }) => {
    test.setTimeout(60_000);
    const { ada, bob } = await bothPlaying(visit);
    await play(ada, ADA_FOUR);
    await Promise.all([phase(ada, "gameover", 20_000), phase(bob, "gameover", 20_000)]);
    const words = await detail(bob).innerText();
    await bob.reload();
    await phase(bob, "gameover");
    await expect(headline(bob)).toHaveText("You lose");
    expect(await detail(bob).innerText()).toBe(words);
    await expect(bob.locator("#their-wins")).toHaveText("1");
    for (const page of [bob, ada]) await page.getByRole("button", { name: "Play again" }).click();
    await Promise.all([playing(ada), playing(bob)]);
    await expect(bob.locator("#their-wins")).toHaveText("1");
  });

  test("a pause costs nobody playing time", async ({ visit }) => {
    test.setTimeout(60_000);
    const { ada, bob } = await bothPlaying(visit);
    await ada.waitForTimeout(3000);
    const left = await ada.locator("#clock").innerText();
    await bob.offline(5000);
    await phase(ada, "paused");
    await Promise.all([phase(ada, "playing", 20_000), phase(bob, "playing", 20_000)]);
    const now = await ada.locator("#clock").innerText();
    const seconds = (text) => Number(text.split(":")[1]);
    expect(seconds(left) - seconds(now)).toBeLessThanOrEqual(2);
    await Promise.all([phase(ada, "gameover", 20_000), phase(bob, "gameover", 20_000)]);
    await expect(headline(ada)).toHaveText("It's a tie");
  });
});
