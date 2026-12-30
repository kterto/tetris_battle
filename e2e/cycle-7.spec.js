import { test, expect, body, bothPlaying, grid, play, ADA_FOUR, ADA_PERFECT, ADA_SPIN, ADA_SPIN_AGAIN, GARBAGE, BOMB } from "./game.js";
import { seeded } from "./addresses.js";

test.use({ baseURL: seeded });

const bombRows = async (page, id) => (await grid(page, id)).filter((c) => c === BOMB).length;
const solid = async (page, id) => (await grid(page, id)).filter((c) => c === GARBAGE).length;
const inStep = async (page) => {
  await expect(body(page)).toHaveAttribute("data-broken", "0");
  await expect(body(page)).toHaveAttribute("data-phase", "playing");
};
const shoot = (page, name) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
/** The label beside Ada's board, on both screens. */
const named = (ada, bob, text) => Promise.all([
  expect(ada.locator("#our-skill")).toHaveText(text),
  expect(bob.locator("#their-skill")).toHaveText(text),
]);

test("a T-spin double sends 4 lines, and the next one 6, named on both screens", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await play(ada, ADA_SPIN);
  await named(ada, bob, "T-spin double");
  await Promise.all([shoot(ada, "ada-t-spin"), shoot(bob, "bob-sees-t-spin")]);
  await expect(ada.locator("#our-sent")).toHaveText("4");
  await expect(bob.locator("#their-sent")).toHaveText("4");
  await expect(bob.locator("#our-skill")).toBeHidden();
  await play(bob, "0:3");
  await expect.poll(() => bombRows(bob, "#ours")).toBe(4);
  expect(await solid(bob, "#ours")).toBe(36);
  await play(ada, ADA_SPIN_AGAIN);
  await named(ada, bob, "Back-to-back T-spin double");
  await Promise.all([shoot(ada, "ada-back-to-back"), shoot(bob, "bob-sees-back-to-back")]);
  await expect(ada.locator("#our-sent")).toHaveText("10");
  await expect(bob.locator("#their-sent")).toHaveText("10");
  for (const page of [ada, bob]) await inStep(page);
});

test("clearing the whole board sends 10 lines", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await play(ada, ADA_PERFECT);
  await named(ada, bob, "Four lines Perfect clear");
  await shoot(ada, "ada-perfect");
  await expect(ada.locator("#our-sent")).toHaveText("10");
  await play(bob, "0:3");
  await expect.poll(() => bombRows(bob, "#ours")).toBe(10);
  for (const page of [ada, bob]) await inStep(page);
});

test("a label goes away after two seconds, and ordinary clears have none", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await play(ada, ADA_FOUR);
  await named(ada, bob, "Four lines");
  await expect(bob.locator("#their-sent")).toHaveText("4");
  // Two bomb rows, one after the other.
  await play(bob, "0:2 0:-1 0:5");
  await expect.poll(() => bombRows(bob, "#ours")).toBe(2);
  await expect(bob.locator("#our-skill")).toBeHidden();
  await expect(ada.locator("#their-skill")).toBeHidden();
  await expect(ada.locator("#our-skill")).toBeHidden({ timeout: 2500 });
  await expect(bob.locator("#their-skill")).toBeHidden();
  for (const page of [ada, bob]) await inStep(page);
});
