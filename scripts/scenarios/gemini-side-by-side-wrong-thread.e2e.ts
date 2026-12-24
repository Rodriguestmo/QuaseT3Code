import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "Side-by-side threads isolate drafts, close right panel before main tab, and open in main view",
  WEB,
  async ({ t3, app, browser, screen }) => {
    const work = await t3.project("work");
    const main = await t3.thread({ project: work, title: "Main thread", messages: ["main msg"] });
    const side = await t3.thread({ project: work, title: "Side thread", messages: ["side msg"] });
    const third = await t3.thread({ project: work, title: "Third thread", messages: ["third"] });
    await browser.setViewport({ width: 1440, height: 900 });

    const tabs = browser.locator("[data-thread-tab]");
    const mainComposer = browser.locator(
      '[data-chat-column]:has(> [data-chat-header]) [data-testid="composer-editor"]',
    );
    const tabBtn = (id: string, title: string) =>
      browser.locator(`[data-thread-tab$="${id}"]`).getByRole("button", title, { exact: true });
    const altOpen = async (id: string, title: string) => {
      await browser.keyboard.down("Alt");
      await tabBtn(id, title).click();
      await browser.keyboard.up("Alt");
    };
    const closeTab = async (id: string) => {
      const btn = browser.locator(`[data-thread-tab$="${id}"] button[aria-label^="Close tab"]`);
      await btn.focus();
      await btn.press("Enter");
    };

    await t3.open(main);
    try {
      await expect(tabs).toHaveCount(3);
      await altOpen(side.threadId, "Side thread");

      const sidePane = browser.locator(`[data-side-chat-pane="${side.threadId}"]`);
      const sideComposer = sidePane.getByRole("textbox");
      await expect(sideComposer).toBeVisible();
      await expect(screen.getByRole("button", "Thread actions for Main thread")).toBeVisible();
      await expect(sidePane.getByRole("button", "Back to subagents")).toBeHidden();
      await app.screenshot("1-alt-click-side-by-side");

      await mainComposer.fill("only for main");
      await sideComposer.fill("only for side");
      await expect(mainComposer).toContainText("only for main");
      await expect(sideComposer).toContainText("only for side");

      // Closing the side thread's top tab keeps main active and the side pane open.
      await closeTab(side.threadId);
      await expect(tabs).toHaveCount(2);
      await expect(screen.getByRole("button", "Thread actions for Main thread")).toBeVisible();
      await expect(sideComposer).toContainText("only for side");
      await app.screenshot("2-top-tab-closed-side-open");

      // Mod+W from inside the side pane closes the right panel first, not Main thread's tab.
      await sideComposer.tap();
      await browser.keyboard.press("ControlOrMeta+w");
      await expect(sidePane).toBeHidden();
      await expect(tabs).toHaveCount(2);
      await expect(screen.getByRole("button", "Thread actions for Main thread")).toBeVisible();
      await app.screenshot("3-mod-w-closed-side-pane-first");

      // Open Third beside Main, close its top tab, then promote it via Open in main view.
      await altOpen(third.threadId, "Third thread");
      const thirdPane = browser.locator(`[data-side-chat-pane="${third.threadId}"]`);
      await expect(thirdPane).toBeVisible();
      await closeTab(third.threadId);
      await expect(tabs).toHaveCount(1);
      await thirdPane.getByRole("button", "Open in main view", { exact: true }).tap();
      await expect(screen.getByRole("button", "Thread actions for Third thread")).toBeVisible();
      await expect(tabs).toHaveCount(2);
      await expect(thirdPane).toBeHidden();

      await tabBtn(main.threadId, "Main thread").tap();
      await expect(mainComposer).toContainText("only for main");
      await expect(thirdPane).toBeHidden();
      await screen.getByRole("button", "Recent threads").tap();
      await screen.getByRole("button", "Side thread", { exact: true }).tap();
      await expect(tabs).toHaveCount(3);
      await expect(mainComposer).toContainText("only for side");
      await app.screenshot("4-open-in-main-and-drafts-intact");
    } finally {
      await app.screenshot("end");
    }
  },
);
