import { test as base, expect } from "@playwright/test";

const HOP_MS = 75;

export const test = base.extend({
  /**
   * Opens a separate browser session whose messages take HOP_MS longer each way.
   * `tamper.toPage` and `tamper.toServer` may change a message, or drop it by returning null.
   * `prepare(page)` runs before the page loads.
   * `page.hangUp()` cuts the connection. The page may connect again.
   * `page.offline(ms)` closes it and refuses new ones for a while.
   * `page.deaf(ms)` loses everything for a while without telling either side, like a dead Wi-Fi.
   * `page.stall(ms)` holds everything back for a while, in order, like a bad connection.
   */
  visit: async ({ browser, baseURL }, use, info) => {
    const problems = [];
    const contexts = [];
    await use(async (path = "/", tamper = {}, prepare = () => {}) => {
      const context = await browser.newContext({ ...info.project.use, baseURL });
      contexts.push(context);
      const page = await context.newPage();
      let stalledUntil = 0, offlineUntil = 0, deafUntil = 0;
      page.connections = 0;
      page.on("pageerror", (e) => problems.push(String(e)));
      page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
      await page.routeWebSocket("**/play", (client) => {
        if (Date.now() < offlineUntil) return client.close();
        // Whatever is lost never arrives later, so such a connection is of no more use.
        let dead = Date.now() < deafUntil;
        if (dead) return client.onMessage(() => {});
        page.connections++;
        const server = client.connectToServer();
        let cut = false;
        page.hangUp = () => { cut = true; return Promise.all([client.close(), server.close()]); };
        const pass = (to, change = (m) => m) => {
          let before = Promise.resolve();
          const send = (m) => {
            dead ||= Date.now() < deafUntil;
            if (dead) return;
            const changed = change(m);
            const due = Math.max(Date.now(), stalledUntil) + HOP_MS;
            // One after another, because a real connection never reorders.
            before = before.then(() => new Promise((sent) => setTimeout(sent, due - Date.now()))).then(() => !cut && changed && to.send(changed));
          };
          // What was sent before closing still arrives.
          const close = () => before.then(() => dead || to.close());
          return { send, close };
        };
        const up = pass(server, tamper.toServer), down = pass(client, tamper.toPage);
        client.onMessage(up.send);
        server.onMessage(down.send);
        client.onClose(up.close);
        server.onClose(down.close);
      });
      await prepare(page);
      page.offline = (ms) => { offlineUntil = Date.now() + ms; return page.hangUp(); };
      page.deaf = (ms) => { deafUntil = Date.now() + ms; };
      page.stall = (ms) => { stalledUntil = Date.now() + ms; };
      await page.goto(path);
      return page;
    });
    await Promise.all(contexts.map((c) => c.close()));
    expect(problems).toEqual([]);
  },
});

export const body = (page) => page.locator("body");
export const image = (page, id) => page.locator(id).evaluate((c) => c.toDataURL());

export async function startGame(visit, tamper, prepare) {
  const ada = await visit("/", {}, prepare);
  await ada.getByRole("button", { name: "Create a room" }).click();
  await expect(ada.getByLabel("Room link")).toHaveValue(/#[A-Z2-9]{6}$/);
  const link = await ada.getByLabel("Room link").inputValue();
  const bob = await visit(link, tamper, prepare);
  return { ada, bob, link };
}

export const playing = (page) => expect(body(page)).toHaveAttribute("data-phase", "playing", { timeout: 6000 });

export async function bothPlaying(visit, tamper, prepare) {
  const { ada, bob } = await startGame(visit, tamper, prepare);
  await Promise.all([playing(ada), playing(bob)]);
  return { ada, bob };
}

/** Colours of the Slate theme, which every new player sees. */
export const EMPTY = "31,37,44", GHOST = "45,53,63", GARBAGE = "107,118,130", BOMB = "184,58,56", SQUARE = "224,184,76";

/** The colour in the middle of each of the 200 squares, read from the screen. */
export const grid = (page, id) => page.locator(id).evaluate((canvas) => {
  const size = canvas.width / 10;
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  return Array.from({ length: 200 }, (_, i) => {
    const p = ((Math.floor(i / 10) + 0.5) * size * canvas.width + ((i % 10) + 0.5) * size) * 4;
    return data.slice(p, p + 3).join();
  });
});

/**
 * Plays "turns:left column of the piece's box" for each piece. A leading "h" holds first.
 * A final "+" or "-" moves the piece down to the floor and turns it once more there, right or left.
 */
export const play = (page, script) => page.evaluate(async (moves) => {
  const press = (code) => { for (const t of ["keydown", "keyup"]) dispatchEvent(new KeyboardEvent(t, { code })); };
  for (const move of moves) {
    const [, hold, turns, column, last] = move.match(/^(h?)(\d):(-?\d)([+-]?)$/);
    if (hold) press("KeyC");
    for (let i = 0; i < Number(turns); i++) press("ArrowUp");
    const by = Number(column) - 3;
    for (let i = 0; i < Math.abs(by); i++) press(by < 0 ? "ArrowLeft" : "ArrowRight");
    if (last) {
      for (let i = 0; i < 20; i++) press("ArrowDown");
      press(last === "+" ? "ArrowUp" : "KeyZ");
    }
    press("Space");
  }
  // Return once the screen shows the result.
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}, script.split(" "));

// These scripts are for TEST_SEED 31.
/** Fills the left nine columns four high, then drops a long piece down the last one. The board is empty afterwards. */
export const ADA_PERFECT = "0:0 0:0 3:7 0:-1 h0:3 3:5 h0:4 1:6 2:2 h1:7";
/** The same with one more piece on top, so four lines go and that piece stays. */
export const ADA_FOUR = "0:0 0:0 3:7 0:-1 h0:3 3:5 h0:4 1:6 2:2 0:0 h1:7";
export const BOB_FOUR = "0:0 0:-1 0:3 h0:6 3:7 0:3 h0:5 2:3 2:0 0:0 h1:7";
/** Builds a slot with a roof over one side and turns a T into it: a T-spin double. Then the same again. */
export const ADA_SPIN = "0:5 h2:7 0:-1 h1:1 h1:4 3:3-";
export const ADA_SPIN_AGAIN = "h1:0 3:8 h1:-2 0:2 0:4 h1:6+";

export { expect };
