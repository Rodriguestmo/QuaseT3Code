import { CommandId, ThreadId } from "@t3tools/contracts";
import { expect } from "e2e";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";

import { T3_HOME } from "../e2e.config.ts";
import { rpcClient, runPromise, test, WEB } from "./t3.ts";

test(
  "Settled and snoozed threads stay parked, get temporary tabs, and return when woke",
  WEB,
  async ({ t3, app, browser, screen }) => {
    const work = await t3.project("work");
    const quiet = await t3.project("quiet");
    const active = await t3.thread({ project: work, title: "Active work", messages: ["a"] });
    const settled = await t3.thread({ project: work, title: "Settled work", messages: ["b"] });
    const snoozed = await t3.thread({ project: work, title: "Snoozed work", messages: ["c"] });
    const done = await t3.thread({ project: quiet, title: "Done yesterday", messages: ["d"] });

    const withClient = <A, E>(
      use: (client: Effect.Success<ReturnType<typeof rpcClient>>) => Effect.Effect<A, E>,
    ) => runPromise(rpcClient(T3_HOME, app.baseUrl ?? "").pipe(Effect.flatMap(use), Effect.scoped));

    await withClient((c) =>
      Effect.gen(function* () {
        const snoozedUntil = DateTime.formatIso(DateTime.add(yield* DateTime.now, { days: 7 }));
        for (const id of [settled.threadId, done.threadId]) {
          yield* c["orchestration.dispatchCommand"]({
            type: "thread.settle",
            commandId: CommandId.make(`scenario:settle:${id}`),
            threadId: ThreadId.make(id),
          });
        }
        yield* c["orchestration.dispatchCommand"]({
          type: "thread.snooze",
          commandId: CommandId.make(`scenario:snooze:${snoozed.threadId}`),
          threadId: ThreadId.make(snoozed.threadId),
          snoozedUntil,
        });
      }),
    );

    await browser.setViewport({ width: 1280, height: 800 });
    const rail = browser.locator("[data-project-rail]");
    const tabs = browser.locator("[data-thread-tab]");
    const recent = screen.getByRole("button", "Recent threads");
    const btn = (name: string) => screen.getByRole("button", name, { exact: true });

    await t3.open(active);
    try {
      await expect(tabs).toHaveCount(1);
      await recent.tap();
      await expect(btn("Settled work")).toBeVisible();
      await expect(btn("Snoozed work")).toBeVisible();
      await app.screenshot("1-parked-in-recent");

      // Opening a settled thread shows a temporary tab that vanishes when switching away.
      await btn("Settled work").tap();
      await expect(tabs).toHaveCount(2);
      await browser.locator(`[data-thread-tab$="${active.threadId}"]`).getByRole("button", "Active work", { exact: true }).tap();
      await expect(tabs).toHaveCount(1);

      // Closing a snoozed thread's temporary tab must not keep it hidden once woken.
      await recent.tap();
      await btn("Snoozed work").tap();
      await expect(tabs).toHaveCount(2);
      const closeBtn = browser.locator(`[data-thread-tab$="${snoozed.threadId}"] button[aria-label^="Close tab"]`);
      await closeBtn.focus();
      await closeBtn.press("Enter");
      await expect(tabs).toHaveCount(1);
      await app.screenshot("2-closed-parked-tab");

      await withClient((c) => c["orchestration.dispatchCommand"]({ type: "thread.unsnooze", commandId: CommandId.make(`scenario:unsnooze:${snoozed.threadId}`), threadId: ThreadId.make(snoozed.threadId), reason: "user" }));
      await expect(tabs).toHaveCount(2);
      await app.screenshot("3-woken-thread-returns-as-tab");

      // A project with only parked threads lands on a draft and still lists parked work.
      await rail.getByRole("button", "quiet", { exact: true }).tap();
      await expect(tabs).toHaveCount(0);
      await recent.tap();
      await expect(btn("Done yesterday")).toBeVisible();
      await app.screenshot("4-only-parked-project-lands-on-draft");
    } finally {
      await app.screenshot("end");
    }
  },
);
