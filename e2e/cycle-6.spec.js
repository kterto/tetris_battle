import { connect } from "node:net";
import { test, expect, body, play, startGame, ADA_FOUR } from "./game.js";
import { OWN_SERVERS, apart, normal } from "./addresses.js";

test("the server says it is well", async ({ request }) => {
  const answer = await request.get(`${normal}/health`);
  expect([answer.status(), await answer.text()]).toEqual([200, "ok"]);
});

test.describe("page and server on different addresses", () => {
  test.skip(!OWN_SERVERS, "needs its own page");
  test.use({ baseURL: apart });

  test("a room link leads to the page, and attacks arrive", async ({ visit }) => {
    const { ada, bob, link } = await startGame(visit);
    expect(link.startsWith(`${apart}/#`)).toBe(true);
    for (const page of [ada, bob]) await expect(body(page)).toHaveAttribute("data-phase", "playing", { timeout: 6000 });
    await play(ada, ADA_FOUR);
    await expect(ada.locator("#our-sent")).toHaveText("4");
    await expect(bob.locator("#their-sent")).toHaveText("4");
    for (const page of [ada, bob]) await expect(body(page)).toHaveAttribute("data-broken", "0");
  });

  test("the page may reach its own server and no other", async ({ page }) => {
    const answer = await page.goto("/");
    const policy = answer.headers()["content-security-policy"];
    expect(policy).toContain("connect-src 'self' ws://127.0.0.1:8124;");
    const blocked = await page.evaluate(() => new Promise((done) => {
      addEventListener("securitypolicyviolation", (e) => done(e.violatedDirective));
      try { new WebSocket("ws://127.0.0.1:8123/play"); } catch { /* The event tells. */ }
      setTimeout(() => done("allowed"), 2000);
    }));
    expect(blocked).toBe("connect-src");
  });
});

/** Answers the page's first message with one refusal, as the server would. */
const refusing = (number) => async (page) => {
  await page.routeWebSocket("**/play", (client) => client.onMessage(() => client.send(Buffer.from([2, number]))));
};

for (const [number, words] of [[5, "The server is full. Please try again in a few minutes."],
  [6, "This room closed because nobody played in it for half an hour."]]) {
  test(`the page explains refusal ${number} and lets the player try again`, async ({ page }) => {
    await refusing(number)(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Create a room" }).click();
    await expect(page.getByRole("status")).toHaveText(words);
    await expect(page.getByRole("button", { name: "Create a room" })).toBeVisible();
  });
}

const REMATCH = new Uint8Array([4]), CREATE = new Uint8Array([1]);
const server = new URL(normal);

/** A connection made by hand, which answers nothing by itself. */
function raw(text) {
  const socket = connect(Number(server.port || 80), server.hostname);
  const got = [];
  const began = Date.now();
  socket.on("data", (d) => got.push(d)).on("error", () => {});
  socket.write(text);
  return { socket, bytes: () => Buffer.concat(got), ended: new Promise((done) => socket.on("close", () => done(Date.now() - began))) };
}

const upgrade = `GET /play HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`;
/** One masked binary message with an empty mask. */
const frame = (body) => Buffer.from([0x82, 0x80 + body.length, 0, 0, 0, 0, ...body]);

test.describe("limits on each connection", () => {
  test.skip(server.protocol === "https:", "needs a plain connection");

  test("a flood of messages ends the connection, and others play on", async ({ visit }) => {
    const flood = raw(upgrade);
    await expect.poll(() => flood.bytes().length).toBeGreaterThan(0);
    flood.socket.write(Buffer.concat(Array.from({ length: 550 }, () => frame(REMATCH))));
    await new Promise((done) => setTimeout(done, 500));
    expect(flood.socket.closed).toBe(false);
    flood.socket.write(Buffer.concat(Array.from({ length: 700 }, () => frame(REMATCH))));
    await flood.ended;
    await startGame(visit);
  });

  test("a request that never ends is cut off after ten seconds", async () => {
    const took = await raw("GET / HTTP/1.1\r\nHost: x\r\n").ended;
    expect(took).toBeGreaterThan(9_000);
    expect(took).toBeLessThan(13_000);
  });

  test("a waiting player who gives no sign of life is pinged, then let go", async () => {
    test.skip(!process.env.FULL_CLOCK, "takes a minute; make prove runs it");
    test.setTimeout(80_000);
    const quiet = raw(upgrade);
    await expect.poll(() => quiet.bytes().length).toBeGreaterThan(0);
    quiet.socket.write(frame(CREATE));
    const took = await quiet.ended;
    expect(took).toBeGreaterThan(58_000);
    expect(took).toBeLessThan(63_000);
    // Two pings, 20 and 40 seconds in.
    expect(quiet.bytes().toString("latin1").split("\x89\x00").length - 1).toBe(2);
  });
});

test("on a slow connection the page takes no clicks until it can use them", async ({ page }) => {
  await page.route("**/client.wasm", async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.getByRole("status")).toHaveText("Loading…");
  await expect(page.getByRole("button", { name: "Create a room" })).toBeDisabled();
  await page.getByRole("button", { name: "Create a room" }).click();
  await expect(page.getByLabel("Room link")).toHaveValue(/#[A-Z2-9]{6}$/);
});
