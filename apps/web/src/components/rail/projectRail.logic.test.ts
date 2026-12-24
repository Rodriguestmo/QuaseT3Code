import { describe, expect, it } from "vite-plus/test";

import {
  closeTab,
  EMPTY_THREAD_TABS,
  highestUsedPercent,
  moveTab,
  recordRecent,
  reopenTab,
  resolveProjectLandingKey,
  resolveTabKeys,
} from "./projectRail.logic";

const none: ReadonlySet<string> = new Set();

describe("thread tabs", () => {
  it("keeps the saved order and puts new threads last", () => {
    const state = { order: ["c", "a"], closed: [] };
    expect(
      resolveTabKeys({ threadKeys: ["a", "b", "c"], state, activeKey: null, attentionKeys: none }),
    ).toEqual(["c", "a", "b"]);
  });

  it("shows a closed tab again only when it is open or needs the user", () => {
    const state = { order: [], closed: ["a", "b", "c"] };
    expect(
      resolveTabKeys({
        threadKeys: ["a", "b", "c"],
        state,
        activeKey: "a",
        attentionKeys: new Set(["b"]),
      }),
    ).toEqual(["a", "b"]);
  });

  it("moves a tab in both directions without touching other projects", () => {
    const state = { order: ["other", "a", "b", "c"], closed: [] };
    expect(moveTab(state, ["a", "b", "c"], "a", "c").order).toEqual(["other", "b", "c", "a"]);
    expect(moveTab(state, ["a", "b", "c"], "c", "a").order).toEqual(["other", "c", "a", "b"]);
    expect(moveTab(state, ["a", "b", "c"], "a", "missing")).toBe(state);
  });

  it("closes onto the next tab, then the previous one", () => {
    expect(closeTab(EMPTY_THREAD_TABS, ["a", "b"], "a").nextKey).toBe("b");
    expect(closeTab(EMPTY_THREAD_TABS, ["a", "b"], "b").nextKey).toBe("a");
    expect(closeTab(EMPTY_THREAD_TABS, ["a"], "a").nextKey).toBeNull();
    expect(reopenTab({ order: [], closed: ["a", "b"] }, "a").closed).toEqual(["b"]);
  });
});

it("lands on the thread opened last, else the first", () => {
  const recent = recordRecent(recordRecent(recordRecent([], "b"), "c"), "other");
  expect(resolveProjectLandingKey(["a", "b", "c"], recent)).toBe("c");
  expect(resolveProjectLandingKey(["a", "b"], recordRecent(recent, "b"))).toBe("b");
  expect(resolveProjectLandingKey(["a"], recent)).toBe("a");
  expect(resolveProjectLandingKey([], recent)).toBeNull();
});

it("reports the fullest usage window", () => {
  expect(highestUsedPercent([{ usedPercent: 12 }, { usedPercent: 81.6 }])).toBe(82);
  expect(highestUsedPercent([])).toBeNull();
});
