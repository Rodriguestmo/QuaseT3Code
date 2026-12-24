import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "Thread tabs keep their order and closed tabs across a reload",
  WEB,
  async ({ t3, app, browser, screen }) => {
    const project = await t3.project("shop");
    const first = await t3.thread({ project, title: "Alpha", messages: ["first"] });
    const second = await t3.thread({ project, title: "Bravo", messages: ["first"] });
    const third = await t3.thread({ project, title: "Charlie", messages: ["first"] });
    await t3.open(first);
    const tab = (thread: { threadId: string }) =>
      browser.locator(`[data-thread-tab$="${thread.threadId}"]`);
    const tabs = browser.locator("[data-thread-tab]");
    await expect(tabs).toHaveCount(3);
    const order = () =>
      browser.evaluate(() =>
        Array.from(document.querySelectorAll("[data-thread-tab]"), (element) => {
          const { left, top, width, height } = element.getBoundingClientRect();
          return {
            key: element.getAttribute("data-thread-tab") ?? "",
            x: left + width / 2,
            y: top + height / 2,
          };
        }),
      );

    try {
      const before = await order();
      const [from, , to] = before;
      if (!from || !to) throw new Error("The tabs did not load");
      await browser.mouse.move(from.x, from.y);
      await browser.mouse.down();
      await browser.mouse.move(from.x + 10, from.y);
      await browser.mouse.move(to.x, to.y);
      await browser.mouse.move(to.x + 2, to.y);
      await browser.mouse.up();
      await expect.poll(async () => (await order()).at(-1)?.key).toBe(from.key);
      const moved = (await order()).map((entry) => entry.key);
      await app.screenshot("after-drag");

      // A resting tab closes without leaving the open thread.
      const close = tab(second).locator('button[aria-label^="Close tab"]');
      await close.focus();
      await close.press("Enter");
      await expect(tabs).toHaveCount(2);

      await t3.open(first);
      await expect(tabs).toHaveCount(2);
      const kept = moved.filter((key) => !key.endsWith(second.threadId));
      expect((await order()).map((entry) => entry.key)).toEqual(kept);

      // Opening the closed thread by its link brings its tab back, and it stays.
      await t3.open(second);
      await expect(tabs).toHaveCount(3);
      await tab(third).getByRole("button", "Charlie", { exact: true }).tap();
      await expect(tabs).toHaveCount(3);

      // Closing the open tab moves to a neighbour and keeps the thread.
      const closeOpen = tab(third).locator('button[aria-label^="Close tab"]');
      await closeOpen.focus();
      await closeOpen.press("Enter");
      await expect(tabs).toHaveCount(2);
      await screen.getByRole("button", "Recent threads").tap();
      await expect(screen.getByRole("button", "Charlie", { exact: true })).toBeVisible();
    } finally {
      await app.screenshot("end");
    }
  },
);
