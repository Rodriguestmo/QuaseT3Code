import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "Many threads, a waiting thread and the stock sidebar work together with the rail",
  WEB,
  async ({ t3, app, browser, screen }) => {
    const shop = await t3.project("shop");
    const blog = await t3.project("blog");
    const home = await t3.thread({ project: shop, title: "Home work", messages: ["first"] });
    for (let batch = 0; batch < 5; batch += 1) {
      await Promise.all(
        Array.from({ length: 5 }, (_, index) =>
          t3.thread({
            project: shop,
            title: `Long running piece of work number ${batch * 5 + index + 1}`,
            messages: ["first"],
          }),
        ),
      );
    }
    const waiting = await t3.thread({
      project: blog,
      title: "Needs an answer",
      messages: ["go"],
      model: "question",
    });
    await browser.setViewport({ width: 1100, height: 700 });
    await t3.open(home);
    const tabs = browser.locator("[data-thread-tab]");
    try {
      await expect(tabs).toHaveCount(26);
      await app.screenshot("many-tabs");
      // The open thread's tab scrolls into view.
      const activeTabInView = () =>
        browser.evaluate(() => {
          const tab = document
            .querySelector('[data-thread-tab] [aria-current="page"]')
            ?.getBoundingClientRect();
          const strip = document
            .querySelector("[data-thread-tab]")
            ?.parentElement?.getBoundingClientRect();
          return !!tab && !!strip && tab.left >= strip.left - 1 && tab.right <= strip.right + 1;
        });
      await expect.poll(activeTabInView).toBe(true);
      // The buttons after the tabs stay on screen however many tabs there are.
      const fits = await browser.evaluate(() => {
        const header = document.querySelector("[data-chat-header]")!;
        const button = header.querySelector('button[aria-label="New thread"]')!;
        const panel = document.querySelector('button[aria-label="Toggle right panel"]')!;
        return (
          button.getBoundingClientRect().right <= panel.getBoundingClientRect().left &&
          document.documentElement.scrollWidth <= window.innerWidth
        );
      });
      expect(fits).toBe(true);

      await screen.getByRole("button", "Waiting on you: 1").tap();
      await screen.getByRole("button", "Needs an answer", { exact: false }).tap();
      await browser.waitForURL(new RegExp(waiting.threadId.split(":")[1] ?? waiting.threadId));
      await expect(tabs).toHaveCount(1);
      await app.screenshot("waiting");

      // A point in the middle of the rail belongs to the rail, not to a hidden resize handle.
      const owner = await browser.evaluate(() => {
        const element = document.elementFromPoint(16, window.innerHeight / 2);
        return element?.closest("[data-project-rail]") !== null;
      });
      expect(owner).toBe(true);

      await browser.keyboard.press("ControlOrMeta+B");
      const sidebar = browser.locator('[data-slot="sidebar-container"]');
      await expect
        .poll(() =>
          browser.evaluate(
            () =>
              document.querySelector('[data-slot="sidebar-container"]')?.getBoundingClientRect()
                .left,
          ),
        )
        .toBe(54);
      await expect(sidebar).toBeVisible();
      await app.screenshot("sidebar-open");
      await browser.locator("[data-project-rail]").getByRole("button", "shop").tap();
      await expect(tabs).toHaveCount(26);
    } finally {
      await app.screenshot("end");
    }
  },
);
