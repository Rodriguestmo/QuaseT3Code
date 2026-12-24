/// <reference lib="dom" />
import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "Long titles, many tabs, narrow windows, and stock sidebar stay inside bounds and reopen tabs",
  WEB,
  async ({ t3, app, browser }) => {
    const project = await t3.project("stress");
    for (let i = 1; i <= 4; i += 1) {
      await t3.thread({ project, title: `Tab ${i}`, messages: [`msg ${i}`] });
    }
    const longA = await t3.thread({
      project,
      title: "Refactor authentication middleware pipeline for multi tenant workspace routing",
      messages: ["long a"],
    });
    const longB = await t3.thread({
      project,
      title: "Investigate flaky websocket reconnection across suspended browser tabs and relays",
      messages: ["long b"],
    });
    await browser.setViewport({ width: 1280, height: 800 });

    const rail = browser.locator("[data-project-rail]");
    const tabs = browser.locator("[data-thread-tab]");
    const inViewport = (label: string) =>
      browser.evaluate((name) => {
        const el = document.querySelector(`header[data-chat-header] button[aria-label="${name}"]`);
        const rect = el?.getBoundingClientRect();
        return !!rect && rect.width > 0 && rect.left >= 0 && rect.right <= window.innerWidth;
      }, label);

    await t3.open(longA);
    try {
      await expect(rail).toBeVisible();
      await expect(browser.locator('[data-slot="sidebar"][data-state="collapsed"]')).toHaveCount(1);
      await expect(tabs).toHaveCount(6);

      // Long titles stay clamped and never push header actions out of the viewport.
      const maxTabWidth = await browser.evaluate(() =>
        Math.max(...Array.from(document.querySelectorAll("[data-thread-tab]"), (e) => e.getBoundingClientRect().width)),
      );
      expect(maxTabWidth).toBeLessThan(220);
      await expect.poll(() => inViewport("New thread")).toBe(true);
      await app.screenshot("1-many-long-tabs-desktop");

      const closeB = browser.locator(`[data-thread-tab$="${longB.threadId}"] button[aria-label^="Close tab"]`);
      await closeB.focus();
      await closeB.press("Enter");
      await expect(tabs).toHaveCount(5);
      await expect.poll(() => inViewport("Recent threads")).toBe(true);

      // Narrow viewport hides the rail while keeping header actions inside 640px.
      await browser.setViewport({ width: 640, height: 800 });
      await expect(rail).toBeHidden();
      await expect.poll(() => inViewport("New thread")).toBe(true);
      await expect.poll(() => inViewport("Recent threads")).toBe(true);
      await app.screenshot("2-narrow-window");

      // Back at desktop width, stock sidebar opens beside the rail and reopens the closed tab.
      await browser.setViewport({ width: 1280, height: 800 });
      await expect(rail).toBeVisible();
      await browser.keyboard.press("ControlOrMeta+b");
      await expect(browser.locator('[data-slot="sidebar"][data-state="expanded"]')).toHaveCount(1);
      await expect
        .poll(() =>
          browser.evaluate(() => {
            const r = document.querySelector("[data-project-rail]")?.getBoundingClientRect();
            const s = document.querySelector("[data-app-sidebar]")?.getBoundingClientRect();
            const h = document.querySelector("[data-chat-header]")?.getBoundingClientRect();
            return !!r && !!s && !!h && s.left >= r.right - 1 && h.left >= s.right - 1;
          }),
        )
        .toBe(true);
      await app.screenshot("3-sidebar-beside-rail");
      await browser.locator(`[data-sidebar-row$=":${longB.threadId}"]`).click();
      await expect(tabs).toHaveCount(6);
      await app.screenshot("4-reopened-from-sidebar");
    } finally {
      await app.screenshot("end");
    }
  },
);
