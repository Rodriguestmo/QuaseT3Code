import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "The rail's shortcuts act on the right thing and leave open popups alone",
  WEB,
  async ({ t3, app, browser, screen }) => {
    const project = await t3.project("shop");
    const first = await t3.thread({ project, title: "Alpha", messages: ["first"] });
    const second = await t3.thread({ project, title: "Bravo", messages: ["first"] });
    await t3.open(second);
    await screen.getByText("first", { exact: true }).waitFor();
    await t3.open(first);
    await screen.getByText("first", { exact: true }).waitFor();
    const tabs = browser.locator("[data-thread-tab]");
    await expect(tabs).toHaveCount(2);
    const panelTab = browser.locator("[data-right-panel-tab-list] [data-active-tab]");

    try {
      await browser.keyboard.press("ControlOrMeta+Shift+D");
      await expect(panelTab).toHaveCount(1);
      await app.screenshot("changes");
      // The panel's tab goes first; the thread's own tab stays.
      await browser.keyboard.press("ControlOrMeta+W");
      await expect(panelTab).toHaveCount(0);
      await expect(tabs).toHaveCount(2);

      await browser.keyboard.press("ControlOrMeta+Shift+B");
      await expect(panelTab).toHaveCount(1);
      await expect(panelTab).toContainText("Browser");
      await app.screenshot("preview");
      await browser.keyboard.press("ControlOrMeta+W");
      await expect(panelTab).toHaveCount(0);
      await expect(tabs).toHaveCount(2);

      // An open popup keeps the shortcut from closing what is behind it.
      await screen.getByRole("button", "Waiting on you").tap();
      await browser.keyboard.press("ControlOrMeta+W");
      await expect(tabs).toHaveCount(2);
      await browser.keyboard.press("Escape");
      await expect(screen.getByText("No thread needs you right now.")).toBeHidden();

      await browser.keyboard.press("Control+Tab");
      await browser.waitForURL(new RegExp(second.threadId.split(":")[1] ?? second.threadId));

      // Held down, the key closes one tab and its repeats never reach the window's own close.
      await browser.evaluate(() => {
        window.addEventListener("keydown", (event) => {
          if (event.repeat && !event.defaultPrevented) document.body.dataset.leakedRepeat = "";
        });
      });
      await browser.keyboard.down("Control");
      await browser.keyboard.down("w");
      await browser.keyboard.down("w");
      await browser.keyboard.down("w");
      await browser.keyboard.up("w");
      await browser.keyboard.up("Control");
      await expect(tabs).toHaveCount(1);
      expect(await browser.evaluate(() => "leakedRepeat" in document.body.dataset)).toBe(false);
      await browser.waitForURL(new RegExp(first.threadId.split(":")[1] ?? first.threadId));

      // On a new thread the key closes that tab, not the window.
      await browser.locator('[data-chat-header] button[aria-label="New thread"]').tap();
      await browser.waitForURL(/draft/);
      await browser.keyboard.press("ControlOrMeta+W");
      await browser.waitForURL(new RegExp(first.threadId.split(":")[1] ?? first.threadId));

      await browser.keyboard.press("ControlOrMeta+/");
      await browser.waitForURL(/settings\/keybindings/);
      await screen.getByLabel("Search keybindings").fill("Diff: Toggle");
      await expect(
        screen.getByRole("button", "Edit shortcut for Diff: Toggle: Ctrl+Shift+D"),
      ).toBeVisible();
      // The thread behind Settings keeps its tab.
      await expect(tabs).toHaveCount(1);
      await app.screenshot("shortcut-list");

      // Unassigning one of the rail's keys sticks, and the key goes back to its stock command.
      await browser
        .locator(
          '[class*="group/row"]:has(button[aria-label^="Edit shortcut for Diff: Toggle: Ctrl+Shift+D"])',
        )
        .last()
        .getByRole("button", "Actions for Diff: Toggle")
        .tap();
      await screen.getByRole("menuitem", "Unassign").tap();
      await expect(
        screen.getByRole("button", "Edit shortcut for Diff: Toggle: Ctrl+Shift+D"),
      ).toBeHidden();
      await app.screenshot("unassigned");
      await browser
        .locator('[class*="group/row"]:has(button[aria-label="Edit shortcut for Diff: Toggle: Unassigned"])')
        .last()
        .getByRole("button", "Actions for Diff: Toggle")
        .tap();
      await screen.getByRole("menuitem", "Reset to default").tap();
      await expect(
        screen.getByRole("button", "Edit shortcut for Diff: Toggle: Ctrl+Shift+D"),
      ).toBeVisible();
      await screen.getByLabel("Search keybindings").fill("Preview: Toggle");
      await expect(
        screen.getByRole("button", "Edit shortcut for Preview: Toggle: Ctrl+Shift+B"),
      ).toBeVisible();
    } finally {
      await app.screenshot("end");
    }
  },
);
