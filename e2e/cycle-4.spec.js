import { test, expect, body, bothPlaying, playing, play, ADA_FOUR } from "./game.js";

const phase = (page, name, timeout = 20_000) => expect(body(page)).toHaveAttribute("data-phase", name, { timeout });
const headline = (page) => page.locator("#headline");
const wins = (page, side) => page.locator(`#${side}-wins .won`);
const seconds = async (page) => { const [m, s] = (await page.locator("#clock").innerText()).split(":"); return m * 60 + Number(s); };
const shot = (page, name) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });

/** Both screens must show the same final scores, each from its own side. */
async function sameResult(ada, bob) {
  const read = (page, side) => Promise.all(["kos", "sent"].map((what) => page.locator(`#${side}-${what}`).innerText()));
  expect(await read(ada, "our")).toEqual(await read(bob, "their"));
  expect(await read(ada, "their")).toEqual(await read(bob, "our"));
  const reason = async (page) => (await page.locator("#detail").innerText()).split("\n")[0];
  expect(await reason(ada)).toBe(await reason(bob));
  for (const page of [ada, bob]) await expect(body(page)).toHaveAttribute("data-broken", "0");
}

/** Drops pieces in the middle until the round is decided. */
async function giveUp(page) {
  while ((await body(page).getAttribute("data-phase")) === "playing") await page.keyboard.press("Space");
}

test.describe("with two-minute rounds", () => {
  test.use({ baseURL: "http://127.0.0.1:8123" });

  test("5 KOs win a round, two rounds win the match, and a rematch starts from zero", async ({ visit }) => {
    test.setTimeout(90_000);
    const { ada, bob } = await bothPlaying(visit);
    await expect(headline(ada)).toHaveText("GO!");
    await expect(ada.locator("#banner")).toBeHidden();
    expect(await seconds(ada)).toBeGreaterThan(100);

    await giveUp(bob);
    await Promise.all([phase(ada, "roundover"), phase(bob, "roundover")]);
    await expect(headline(ada)).toHaveText("You win round 1");
    await expect(headline(bob)).toHaveText("You lose round 1");
    await expect(ada.locator("#detail")).toContainText("5 KOs!");
    await sameResult(ada, bob);
    await Promise.all([shot(ada, "ada-wins-round"), shot(bob, "bob-loses-round")]);

    await Promise.all([phase(ada, "countdown"), phase(bob, "countdown")]);
    await expect(ada.locator("#detail")).toHaveText("Round 2");
    await expect(wins(ada, "our")).toHaveCount(1);
    await expect(wins(bob, "their")).toHaveCount(1);
    await expect(ada.locator("#our-kos")).toHaveText("0");
    await shot(ada, "ada-round-2");
    await Promise.all([playing(ada), playing(bob)]);

    await giveUp(bob);
    await Promise.all([phase(ada, "matchover"), phase(bob, "matchover")]);
    await expect(headline(ada)).toHaveText("You win the match!");
    await expect(headline(bob)).toHaveText("You lose the match");
    await expect(wins(ada, "our")).toHaveCount(2);
    await sameResult(ada, bob);

    await bob.getByRole("button", { name: "Play again" }).click();
    await expect(bob.locator("#detail")).toContainText("Waiting for your friend to accept");
    await expect(ada.locator("#detail")).toContainText("Your friend wants to play again!");
    await Promise.all([shot(ada, "ada-wins-match"), shot(bob, "bob-loses-match")]);
    await ada.getByRole("button", { name: "Play again" }).click();
    await Promise.all([phase(ada, "countdown"), phase(bob, "countdown")]);
    for (const page of [ada, bob]) {
      await expect(page.locator("#detail")).toHaveText("Round 1");
      await expect(page.locator(".wins .won")).toHaveCount(0);
      await expect(page.locator("#clock")).toHaveText("2:00");
    }
    await Promise.all([playing(ada), playing(bob)]);
  });

  test("leaving during a match tells the friend", async ({ visit }) => {
    const { ada, bob } = await bothPlaying(visit);
    await bob.close();
    await expect(ada.locator("#status")).toHaveText("Your friend left the game.");
    await expect(ada.locator("#banner")).toBeHidden();
  });
});

test.describe("with twelve-second rounds", () => {
  test.use({ baseURL: "http://127.0.0.1:8125" });

  test("time up: more lines sent wins, and an exact tie is played again", async ({ visit }) => {
    test.setTimeout(90_000);
    const { ada, bob } = await bothPlaying(visit);
    // Nobody does anything in round 1.
    await Promise.all([phase(ada, "roundover"), phase(bob, "roundover")]);
    for (const page of [ada, bob]) await expect(headline(page)).toHaveText("It's a tie");
    await sameResult(ada, bob);
    await shot(ada, "tie");
    await phase(ada, "countdown");
    await expect(ada.locator("#detail")).toHaveText("Round 1");
    await expect(ada.locator(".wins .won")).toHaveCount(0);

    await Promise.all([playing(ada), playing(bob)]);
    await play(ada, ADA_FOUR);
    await Promise.all([phase(ada, "roundover"), phase(bob, "roundover")]);
    await expect(headline(ada)).toHaveText("You win round 1");
    await expect(headline(bob)).toHaveText("You lose round 1");
    await expect(ada.locator("#detail")).toContainText("Same KOs, more lines sent\nKOs 0 to 0, lines sent 4 to 0");
    await sameResult(ada, bob);
  });

  test("time up: more KOs win over more lines", async ({ visit }) => {
    test.setTimeout(60_000);
    const { ada, bob } = await bothPlaying(visit);
    await play(ada, ADA_FOUR);
    await expect(ada.locator("#our-sent")).toHaveText("4");
    // Ada tops out once by herself.
    while ((await ada.locator("#their-kos").innerText()) === "0") await play(ada, "0:3");
    await Promise.all([phase(ada, "roundover"), phase(bob, "roundover")]);
    await expect(headline(bob)).toHaveText("You win round 1");
    await expect(bob.locator("#detail")).toContainText("More KOs\nKOs 1 to 0, lines sent 0 to 4");
    await expect(headline(ada)).toHaveText("You lose round 1");
    await sameResult(ada, bob);
  });

  test("a late connection does not cost playing time or change the result", async ({ visit }) => {
    test.setTimeout(60_000);
    const { ada, bob } = await bothPlaying(visit);
    await ada.waitForTimeout(8000);
    bob.stall(5000);
    await play(ada, ADA_FOUR);
    await expect(ada.locator("#status")).toHaveText("Time! Waiting for your friend to finish…", { timeout: 10_000 });
    await Promise.all([phase(ada, "roundover"), phase(bob, "roundover")]);
    await expect(headline(ada)).toHaveText("You win round 1");
    await sameResult(ada, bob);
  });
});

test.describe("with the real clock", () => {
  test.skip(!process.env.FULL_CLOCK, "takes over two minutes; run by `make prove`");
  test.use({ baseURL: "http://127.0.0.1:8124" });

  test("a round lasts two real minutes", async ({ visit }) => {
    test.setTimeout(180_000);
    const { ada, bob } = await bothPlaying(visit);
    const start = Date.now();
    await play(bob, "0:3");
    await phase(ada, "roundover", 140_000);
    const took = (Date.now() - start) / 1000;
    console.log(`the round took ${took.toFixed(1)} seconds`);
    expect(took).toBeGreaterThan(118);
    expect(took).toBeLessThan(123);
    await phase(bob, "roundover");
    await sameResult(ada, bob);
  });
});
