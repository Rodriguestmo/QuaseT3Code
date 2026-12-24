/** Statuses where the agent stopped and only the user can move the thread on. */
const NEEDS_YOU: ReadonlySet<string> = new Set(["approval", "input", "action", "request"]);

export function needsYou(status: string): boolean {
  return NEEDS_YOU.has(status);
}

export interface ThreadTabsState {
  /** Thread keys in the order the user left them, across all projects. */
  readonly order: readonly string[];
  readonly closed: readonly string[];
}

export const EMPTY_THREAD_TABS: ThreadTabsState = { order: [], closed: [] };

/**
 * The tabs of one project. Saved tabs keep their place and new threads go last. A closed tab stays
 * away until its thread is opened or needs the user, so closing one can never hide a question.
 */
export function resolveTabKeys(input: {
  readonly threadKeys: readonly string[];
  readonly state: ThreadTabsState;
  readonly activeKey: string | null;
  readonly attentionKeys: ReadonlySet<string>;
}): string[] {
  const rank = new Map(input.state.order.map((key, index) => [key, index] as const));
  const closed = new Set(input.state.closed);
  return input.threadKeys
    .filter((key) => !closed.has(key) || key === input.activeKey || input.attentionKeys.has(key))
    .map((key, index) => ({ key, index, rank: rank.get(key) ?? Number.POSITIVE_INFINITY }))
    .toSorted((a, b) => (a.rank === b.rank ? a.index - b.index : a.rank - b.rank))
    .map(({ key }) => key);
}

/** Moves a tab onto another one's place, keeping the saved order of every other project. */
export function moveTab(
  state: ThreadTabsState,
  tabKeys: readonly string[],
  from: string,
  to: string,
): ThreadTabsState {
  const target = tabKeys.indexOf(to);
  if (from === to || target === -1 || !tabKeys.includes(from)) return state;
  const moved = tabKeys.filter((key) => key !== from);
  moved.splice(target, 0, from);
  const shown = new Set(tabKeys);
  return { ...state, order: [...state.order.filter((key) => !shown.has(key)), ...moved] };
}

export function closeTab(
  state: ThreadTabsState,
  tabKeys: readonly string[],
  key: string,
): { readonly state: ThreadTabsState; readonly nextKey: string | null } {
  const index = tabKeys.indexOf(key);
  return {
    state: { ...state, closed: [...state.closed.filter((entry) => entry !== key), key] },
    nextKey: tabKeys[index + 1] ?? tabKeys[index - 1] ?? null,
  };
}

export function reopenTab(state: ThreadTabsState, key: string): ThreadTabsState {
  return state.closed.includes(key)
    ? { ...state, closed: state.closed.filter((entry) => entry !== key) }
    : state;
}

/** Drops keys of threads that no longer exist. Call it only once every thread list has loaded. */
export function pruneTabs(state: ThreadTabsState, known: ReadonlySet<string>): ThreadTabsState {
  return {
    order: state.order.filter((key) => known.has(key)),
    closed: state.closed.filter((key) => known.has(key)),
  };
}

/** Where a click on a project lands: the thread visited last, or its first tab. */
export function resolveProjectLandingKey(
  tabs: ReadonlyArray<{ readonly key: string; readonly lastVisitedAt: string | undefined }>,
): string | null {
  let best: { key: string; at: number } | null = null;
  for (const tab of tabs) {
    const at = tab.lastVisitedAt === undefined ? Number.NaN : Date.parse(tab.lastVisitedAt);
    if (!Number.isNaN(at) && (best === null || at > best.at)) best = { key: tab.key, at };
  }
  return best?.key ?? tabs[0]?.key ?? null;
}

/** The fullest window of the account, which is the one that stops work first. */
export function highestUsedPercent(
  windows: ReadonlyArray<{ readonly usedPercent: number }>,
): number | null {
  if (windows.length === 0) return null;
  return Math.round(Math.max(...windows.map((window) => window.usedPercent)));
}
