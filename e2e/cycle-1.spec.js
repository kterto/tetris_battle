import { test, expect, body, image, startGame, playing, bothPlaying, grid, EMPTY } from "./game.js";

test("two players join by link and see each other move", async ({ visit }) => {
  const { ada, bob } = await startGame(visit);
  await expect(ada.getByRole("status")).toHaveText("3");
  await expect(bob.getByRole("status")).toHaveText("3");
  await Promise.all([playing(ada), playing(bob)]);

  const before = await image(bob, "#theirs");
  await ada.keyboard.press("ArrowLeft");
  await ada.keyboard.press("ArrowLeft");
  await ada.keyboard.press("Space");
  await expect.poll(() => image(bob, "#theirs")).not.toBe(before);

  const adasView = await image(ada, "#theirs");
  await bob.keyboard.press("ArrowRight");
  await bob.keyboard.press("Space");
  await expect.poll(() => image(ada, "#theirs")).not.toBe(adasView);

  for (const key of ["ArrowRight", "ArrowRight", "ArrowRight", "Space"]) await ada.keyboard.press(key);
  await ada.screenshot({ path: test.info().outputPath("ada.png") });
  await bob.screenshot({ path: test.info().outputPath("bob.png") });

  // The server and the friend's browser compare hashes on every report, 20 times a second.
  await expect.poll(async () => Number(await body(ada).getAttribute("data-their-tick"))).toBeGreaterThan(200);
  await expect.poll(async () => Number(await body(bob).getAttribute("data-their-tick"))).toBeGreaterThan(200);
  for (const page of [ada, bob]) {
    await expect(body(page)).toHaveAttribute("data-phase", "playing");
    await expect(body(page)).toHaveAttribute("data-broken", "0");
  }
});

test("a third browser is told the room is full", async ({ visit }) => {
  const { ada, link } = await startGame(visit);
  await playing(ada);
  const eve = await visit(link);
  await expect(eve.getByRole("status")).toHaveText("That room is full.");
  await expect(body(ada)).toHaveAttribute("data-phase", "playing");
});

test("a wrong code says so", async ({ visit }) => {
  const page = await visit("/#ZZZZZZ");
  await expect(page.getByRole("status")).toHaveText("That room does not exist.");
});

test("a code can be typed instead of using the link", async ({ visit }) => {
  const ada = await visit();
  await ada.getByRole("button", { name: "Create a room" }).click();
  await expect(ada.getByLabel("Room link")).toHaveValue(/#/);
  const code = (await ada.getByLabel("Room link").inputValue()).split("#")[1];
  const bob = await visit();
  await bob.getByLabel("Or enter a room code").fill(code.toLowerCase());
  await bob.getByRole("button", { name: "Join", exact: true }).click();
  await playing(bob);
});

test("closing the tab tells the friend", async ({ visit }) => {
  const { ada, bob } = await startGame(visit);
  await playing(ada);
  await bob.close();
  await expect(ada.getByRole("status")).toHaveText("Your friend lost the connection.");
});

test("the copy button copies the room link", async ({ visit }) => {
  const page = await visit();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Create a room" }).click();
  await expect(page.getByLabel("Room link")).toHaveValue(/#[A-Z2-9]{6}$/);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(await page.getByLabel("Room link").inputValue());
});

test("a player's game keeps running while their page is hidden", async ({ visit }) => {
  const { ada, bob } = await startGame(visit);
  await Promise.all([playing(ada), playing(bob)]);
  // Browsers stop paint callbacks on hidden pages.
  await ada.evaluate(() => { window.requestAnimationFrame = () => 0; });
  const tick = async () => Number(await body(bob).getAttribute("data-their-tick"));
  const start = await tick();
  const seen = new Set();
  await expect.poll(async () => {
    seen.add(await image(bob, "#theirs"));
    return tick();
  }, { timeout: 8000, intervals: [100] }).toBeGreaterThan(start + 200);
  expect(seen.size).toBeGreaterThan(2);
});

/** Creates a room here and lets a new friend join it. */
async function startOver(page, visit) {
  await page.getByRole("button", { name: "Create a room" }).click();
  await expect(page.getByLabel("Room link")).toBeVisible();
  const friend = await visit(await page.getByLabel("Room link").inputValue());
  await Promise.all([playing(page), playing(friend)]);
  await page.keyboard.press("Space");
  await expect.poll(async () => (await grid(friend, "#theirs")).slice(180).filter((c) => c !== EMPTY).length).toBeGreaterThan(0);
}

test("the link of a room that is gone still lets you start a game", async ({ visit }) => {
  const page = await visit("/#ZZZZZZ");
  await expect(page.getByRole("status")).toHaveText("That room does not exist.");
  await expect(page).toHaveURL(/\/$/);
  await startOver(page, visit);
});

test("after a friend leaves, you can go back and start again", async ({ visit }) => {
  const { ada, bob } = await bothPlaying(visit);
  await bob.close();
  await expect(ada.getByRole("status")).toHaveText("Your friend lost the connection.");
  await ada.getByRole("button", { name: "Back to the start" }).click();
  await expect(ada.locator("#game")).toBeHidden();
  await expect(ada.getByRole("status")).toHaveText("");
  await startOver(ada, visit);
});

test("after the connection is lost, you can go back to the start", async ({ visit }) => {
  const { ada } = await bothPlaying(visit);
  await ada.offline(5000);
  await expect(ada.getByRole("status")).toHaveText("The connection was lost. Trying to get back…");
  await ada.getByRole("button", { name: "Back to the start" }).click();
  await ada.waitForTimeout(5000);
  await startOver(ada, visit);
});

test("opening a link in a tab that already shows the game joins that room", async ({ visit }) => {
  const ada = await visit();
  const bob = await visit("/#ZZZZZZ");
  await expect(bob.getByRole("status")).toHaveText("That room does not exist.");
  await ada.getByRole("button", { name: "Create a room" }).click();
  await expect(ada.getByLabel("Room link")).toHaveValue(/#[A-Z2-9]{6}$/);
  await bob.goto(await ada.getByLabel("Room link").inputValue());
  await Promise.all([playing(ada), playing(bob)]);
});
