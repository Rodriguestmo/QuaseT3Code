/// <reference lib="dom" />
import type { RuntimeMode } from "@t3tools/contracts";
import { expect } from "e2e";
import * as Effect from "effect/Effect";

import { T3_HOME } from "../e2e.config.ts";
import { environmentId, rpcClient, runPromise, test, WEB } from "./t3.ts";

test(
  "Closed tabs return when waiting on approval or question and clear Waiting on you once answered",
  WEB,
  async ({ t3, app, browser, screen }) => {
    // Supervised mode makes the approval recording wait for an answer.
    const setRuntimeMode = (mode: RuntimeMode) =>
      runPromise(
        Effect.gen(function* () {
          const client = yield* rpcClient(T3_HOME, app.baseUrl ?? "");
          const previous = (yield* client["server.getSettings"]({})).defaultRuntimeMode;
          yield* client["server.updateSettings"]({ patch: { defaultRuntimeMode: mode } });
          return previous;
        }).pipe(Effect.scoped),
      );
    const previousMode = await setRuntimeMode("approval-required");
    const alpha = await t3.project("alpha");
    const beta = await t3.project("beta");
    const idle = await t3.thread({ project: alpha, title: "Idle work", messages: ["hello"] });
    const ask = await t3.thread({
      project: alpha,
      title: "Needs choice",
      messages: ["Ask me"],
      model: "question",
    });
    const approve = await t3.thread({
      project: beta,
      title: "Needs approval",
      messages: ["Run write"],
      model: "approval",
    });
    await browser.setViewport({ width: 1280, height: 800 });

    const envId = await runPromise(environmentId(app.baseUrl ?? ""));
    await browser.addInitScript(
      (value) => localStorage.setItem("quaset3code:thread-tabs", value),
      JSON.stringify({
        order: [],
        closed: [`${envId}:${ask.threadId}`, `${envId}:${approve.threadId}`],
      }),
    );

    const rail = browser.locator("[data-project-rail]");
    const tabs = browser.locator("[data-thread-tab]");
    const popover = browser.locator('[data-slot="popover-popup"]');

    await t3.open(idle);
    try {
      // Closed tab needing user input must still surface in the tab bar and Waiting on you.
      await expect(tabs).toHaveCount(2);
      await expect(rail.getByRole("button", "Waiting on you: 2", { exact: true })).toBeVisible();
      await app.screenshot("1-closed-waiting-tab-returned");

      // Trying to close a waiting thread's tab while on another tab must not hide it.
      const closeAsk = browser.locator(
        `[data-thread-tab$="${ask.threadId}"] button[aria-label^="Close tab"]`,
      );
      await closeAsk.focus();
      await closeAsk.press("Enter");
      await expect(tabs).toHaveCount(2);

      // Jump across projects via Waiting on you to the approval thread and approve it.
      await rail.getByRole("button", "Waiting on you: 2", { exact: true }).tap();
      await expect(popover.getByRole("button", "Needs choice", { exact: false })).toBeVisible();
      await expect(popover.getByRole("button", "Needs approval", { exact: false })).toBeVisible();
      await app.screenshot("2-waiting-popover");

      await popover.getByRole("button", "Needs approval", { exact: false }).tap();
      await expect(screen.getByRole("button", "Thread actions for Needs approval")).toBeVisible();
      await expect(tabs).toHaveCount(1);
      await expect(browser.locator('[data-v2-item-type="approval_request"]')).toBeVisible();
      await screen.getByRole("button", "Allow once", { exact: true }).tap();
      await expect(rail.getByRole("button", "Waiting on you: 1", { exact: true })).toBeVisible();
      await app.screenshot("3-after-approval");

      // Jump back to alpha's question thread, answer it, and verify its tab stays open.
      await rail.getByRole("button", "Waiting on you: 1", { exact: true }).tap();
      await popover.getByRole("button", "Needs choice", { exact: false }).tap();
      await expect(screen.getByRole("button", "Thread actions for Needs choice")).toBeVisible();
      await screen.getByRole("button", "Strict schemas (Recommended)", { exact: false }).tap();
      await expect(rail.getByRole("button", "Waiting on you", { exact: true })).toBeVisible();

      await browser
        .locator(`[data-thread-tab$="${idle.threadId}"]`)
        .getByRole("button", "Idle work", { exact: true })
        .tap();
      await expect(tabs).toHaveCount(2);
      await app.screenshot("4-answered-tab-stays-open");
    } finally {
      await app.screenshot("end");
      await setRuntimeMode(previousMode);
    }
  },
);
