import { test as base, expect } from "@playwright/test";

const HOP_MS = 75;

const test = base.extend({
  /** Opens a separate browser session whose messages take HOP_MS longer each way. */
  visit: async ({ browser }, use, info) => {
    const problems = [];
    const contexts = [];
    await use(async (path = "/") => {
      const context = await browser.newContext(info.project.use);
      contexts.push(context);
      const page = await context.newPage();
      page.on("pageerror", (e) => problems.push(String(e)));
      page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
      await page.routeWebSocket("**/play", (client) => {
        const server = client.connectToServer();
        client.onMessage((m) => setTimeout(() => server.send(m), HOP_MS));
        server.onMessage((m) => setTimeout(() => client.send(m), HOP_MS));
      });
      await page.goto(path);
      return page;
    });
    await Promise.all(contexts.map((c) => c.close()));
    expect(problems).toEqual([]);
  },
});

const body = (page) => page.locator("body");
const image = (page, id) => page.locator(id).evaluate((c) => c.toDataURL());

async function startGame(visit) {
  const ada = await visit();
  await ada.getByRole("button", { name: "Create a room" }).click();
  await expect(ada.getByLabel("Room link")).toHaveValue(/#[A-Z2-9]{6}$/);
  const link = await ada.getByLabel("Room link").inputValue();
  const bob = await visit(link);
  return { ada, bob, link };
}

const playing = (page) => expect(body(page)).toHaveAttribute("data-phase", "playing", { timeout: 6000 });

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
  await expect(ada.getByRole("status")).toHaveText("Your friend left the game.");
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
  }, { timeout: 8000 }).toBeGreaterThan(start + 200);
  expect(seen.size).toBeGreaterThan(2);
});
