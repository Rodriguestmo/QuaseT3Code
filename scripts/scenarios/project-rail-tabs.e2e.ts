import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "Projects show in the rail and their threads as tabs, two of them side by side",
  WEB,
  async ({ t3, app, browser, screen }) => {
    const shop = await t3.project("shop");
    const blog = await t3.project("blog");
    const cart = await t3.thread({ project: shop, title: "Fix the cart", messages: ["first"] });
    const checkout = await t3.thread({ project: shop, title: "Checkout page", messages: ["one"] });
    await t3.thread({ project: blog, title: "Write a post", messages: ["first"] });
    await browser.setViewport({ width: 1280, height: 800 });

    await t3.open(cart);
    const rail = browser.locator("[data-project-rail]");
    const tabs = browser.locator("[data-thread-tab]");
    try {
      await expect(rail).toBeVisible();
      await expect(tabs).toHaveCount(2);
      await app.screenshot("1-tabs");

      const beside = browser.locator(
        `[data-thread-tab$="${checkout.threadId}"] button[aria-label*="beside"]`,
      );
      await beside.focus();
      await beside.press("Enter");
      await expect(
        browser.locator(`[data-side-chat-pane="${checkout.threadId}"]`).getByRole("textbox"),
      ).toBeVisible();
      await app.screenshot("2-side-by-side");

      // Closing a tab keeps the thread: it moves to the list beside the tabs.
      const closeCheckout = browser.locator(
        `[data-thread-tab$="${checkout.threadId}"] button[aria-label^="Close tab"]`,
      );
      await closeCheckout.focus();
      await closeCheckout.press("Enter");
      await expect(tabs).toHaveCount(1);
      await screen.getByRole("button", "Recent threads").tap();
      await browser.locator('[data-slot="popover-close"]').tap();
      await expect(tabs).toHaveCount(2);
      await app.screenshot("reopened");

      await rail.getByRole("button", "blog", { exact: true }).tap();
      await expect(tabs).toHaveCount(1);
      await app.screenshot("3-other-project");

      await rail.getByRole("button", "Usage limits", { exact: false }).tap();
      await app.screenshot("4-usage");
    } finally {
      await app.screenshot("end");
    }
  },
);
