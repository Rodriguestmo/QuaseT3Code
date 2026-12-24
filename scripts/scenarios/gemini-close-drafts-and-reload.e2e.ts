/// <reference lib="dom" />
import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "Closing tabs keeps unsent drafts, lands on draft when empty, and persists across reload",
  WEB,
  async ({ t3, app, browser, screen }) => {
    const alpha = await t3.project("alpha");
    const beta = await t3.project("beta");
    const one = await t3.thread({ project: alpha, title: "First task", messages: ["alpha one"] });
    const two = await t3.thread({ project: alpha, title: "Second task", messages: ["alpha two"] });
    const three = await t3.thread({
      project: alpha,
      title: "Third task",
      messages: ["alpha three"],
    });
    await t3.thread({ project: beta, title: "Beta work", messages: ["beta one"] });
    await browser.setViewport({ width: 1280, height: 800 });

    const rail = browser.locator("[data-project-rail]");
    const tabs = browser.locator("[data-thread-tab]");
    const composer = screen.getByTestId("composer-editor");
    const closeTab = async (threadId: string) => {
      const btn = browser.locator(
        `[data-thread-tab$="${threadId}"] button[aria-label^="Close tab"]`,
      );
      await btn.focus();
      await btn.press("Enter");
    };

    await t3.open(one);
    try {
      await expect(tabs).toHaveCount(3);
      await composer.fill("unsent draft for first");
      await expect(composer).toContainText("unsent draft for first");

      await closeTab(two.threadId);
      await closeTab(three.threadId);
      await expect(tabs).toHaveCount(1);

      // Closing the last open tab lands on a fresh draft without wiping closed threads.
      await closeTab(one.threadId);
      await expect(tabs).toHaveCount(0);
      await expect(screen.getByRole("button", "Recent threads")).toBeVisible();
      await expect
        .poll(() =>
          browser.evaluate(() =>
            (document.querySelector('[data-testid="composer-editor"]')?.textContent ?? "").includes(
              "unsent draft for first",
            ),
          ),
        )
        .toBe(false);
      await app.screenshot("1-all-tabs-closed-on-draft");

      // Switching away and back to an all-closed project reopens its last visited thread.
      await rail.getByRole("button", "beta", { exact: true }).tap();
      await expect(tabs).toHaveCount(1);
      await rail.getByRole("button", "alpha", { exact: true }).tap();
      await expect(screen.getByRole("button", "Thread actions for First task")).toBeVisible();
      await expect(tabs).toHaveCount(1);
      await expect(composer).toContainText("unsent draft for first");
      await app.screenshot("2-project-reopened-with-draft");

      // Full reload preserves closed tabs and keeps closed threads intact in Recent threads.
      await t3.open(one);
      await expect(tabs).toHaveCount(1);
      await expect(composer).toContainText("unsent draft for first");
      await screen.getByRole("button", "Recent threads").tap();
      await expect(screen.getByRole("button", "Second task", { exact: true })).toBeVisible();
      await screen.getByRole("button", "Third task", { exact: true }).tap();
      await expect(tabs).toHaveCount(2);
      await expect(screen.getByRole("button", "Thread actions for Third task")).toBeVisible();
      await expect(screen.getByText("alpha three")).toBeVisible();
      await app.screenshot("3-persisted-after-reload");
    } finally {
      await app.screenshot("end");
    }
  },
);
