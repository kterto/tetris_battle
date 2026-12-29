import { test as base, expect } from "@playwright/test";

const HOP_MS = 75;

export const test = base.extend({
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

export const body = (page) => page.locator("body");
export const image = (page, id) => page.locator(id).evaluate((c) => c.toDataURL());

export async function startGame(visit) {
  const ada = await visit();
  await ada.getByRole("button", { name: "Create a room" }).click();
  await expect(ada.getByLabel("Room link")).toHaveValue(/#[A-Z2-9]{6}$/);
  const link = await ada.getByLabel("Room link").inputValue();
  const bob = await visit(link);
  return { ada, bob, link };
}

export const playing = (page) => expect(body(page)).toHaveAttribute("data-phase", "playing", { timeout: 6000 });

export { expect };
