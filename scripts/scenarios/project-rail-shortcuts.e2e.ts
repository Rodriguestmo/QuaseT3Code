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

      // An open popup keeps the shortcut from closing what is behind it.
      await screen.getByRole("button", "Waiting on you").tap();
      await browser.keyboard.press("ControlOrMeta+W");
      await expect(tabs).toHaveCount(2);
      await browser.keyboard.press("Escape");
      await expect(screen.getByText("No thread needs you right now.")).toBeHidden();

      await browser.keyboard.press("Control+Tab");
      await browser.waitForURL(new RegExp(second.threadId.split(":")[1] ?? second.threadId));

      await browser.keyboard.press("ControlOrMeta+W");
      await expect(tabs).toHaveCount(1);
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
    } finally {
      await app.screenshot("end");
    }
  },
);
