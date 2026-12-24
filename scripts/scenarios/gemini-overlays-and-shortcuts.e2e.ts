import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "Overlays block tab shortcuts while mod+shift+d, mod+w, ctrl+tab, and mod+/ coordinate cleanly",
  WEB,
  async ({ t3, app, browser, screen }) => {
    const project = await t3.project("keys");
    const first = await t3.thread({ project, title: "Alpha tab", messages: ["one"] });
    const second = await t3.thread({ project, title: "Beta tab", messages: ["two"] });
    const third = await t3.thread({ project, title: "Gamma tab", messages: ["three"] });
    await browser.setViewport({ width: 1280, height: 800 });

    const rail = browser.locator("[data-project-rail]");
    const tabs = browser.locator("[data-thread-tab]");
    const palette = browser.locator('[data-slot="command-dialog-popup"][data-open]');

    await t3.open(first);
    try {
      await expect(tabs).toHaveCount(3);
      await browser
        .locator(`[data-thread-tab$="${second.threadId}"]`)
        .getByRole("button", "Beta tab", { exact: true })
        .tap();
      await expect(screen.getByRole("button", "Thread actions for Beta tab")).toBeVisible();
      await browser
        .locator(`[data-thread-tab$="${third.threadId}"]`)
        .getByRole("button", "Gamma tab", { exact: true })
        .tap();
      await expect(screen.getByRole("button", "Thread actions for Gamma tab")).toBeVisible();

      // Command palette must block mod+w and mod+/.
      await rail.getByRole("button", "Search", { exact: true }).tap();
      await expect(palette).toBeVisible();
      await browser.keyboard.press("ControlOrMeta+w");
      await browser.keyboard.press("ControlOrMeta+/");
      await expect(palette).toBeVisible();
      await browser.keyboard.press("Escape");
      await expect(tabs).toHaveCount(3);

      // Active tab menu must also block mod+w and mod+/.
      await screen.getByRole("button", "Thread actions for Gamma tab").tap();
      await expect(screen.getByRole("menuitem", "Rename thread")).toBeVisible();
      await browser.keyboard.press("ControlOrMeta+w");
      await browser.keyboard.press("ControlOrMeta+/");
      await browser.keyboard.press("Escape");
      await expect(tabs).toHaveCount(3);
      await expect(screen.getByRole("button", "Thread actions for Gamma tab")).toBeVisible();
      await app.screenshot("1-overlays-blocked-shortcuts");

      // mod+shift+d opens Changes; first mod+w closes Changes, second closes Gamma's tab.
      await browser.keyboard.press("ControlOrMeta+Shift+d");
      await expect(screen.getByRole("button", "Close Diff", { exact: true })).toBeVisible();
      await browser.keyboard.press("ControlOrMeta+w");
      await expect(screen.getByRole("button", "Close Diff", { exact: true })).toBeHidden();
      await expect(tabs).toHaveCount(3);
      await browser.keyboard.press("ControlOrMeta+w");
      await expect(tabs).toHaveCount(2);
      await expect(screen.getByRole("button", "Thread actions for Beta tab")).toBeVisible();
      await app.screenshot("2-mod-w-panel-then-tab");

      // Ctrl+Tab lands on the just-closed Gamma thread and automatically restores its tab.
      await browser.keyboard.press("Control+Tab");
      await expect(screen.getByRole("button", "Thread actions for Gamma tab")).toBeVisible();
      await expect(tabs).toHaveCount(3);
      await browser.keyboard.press("Control+Shift+Tab");
      await expect(screen.getByRole("button", "Thread actions for Alpha tab")).toBeVisible();

      // mod+/ opens /settings/keybindings, where mod+w must not close background thread tabs.
      await browser.keyboard.press("ControlOrMeta+/");
      await browser.waitForURL(/\/settings\/keybindings/);
      await expect(screen.getByLabel("Search keybindings")).toBeVisible();
      await browser.keyboard.press("ControlOrMeta+w");
      await app.screenshot("3-keybindings-from-mod-slash");
      await screen.getByRole("button", "Close", { exact: true }).tap();
      await rail.getByRole("button", "keys", { exact: true }).tap();
      await expect(tabs).toHaveCount(3);
    } finally {
      await app.screenshot("end");
    }
  },
);
