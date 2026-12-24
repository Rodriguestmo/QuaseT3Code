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

/** Oldest first, so sending a message never moves a tab and a new thread goes last. */
export function byCreation<
  T extends { readonly key: string; readonly thread: { readonly createdAt: string } },
>(entries: readonly T[]): T[] {
  const id = ({ key, thread }: T) => `${thread.createdAt} ${key}`;
  return entries.toSorted((a, b) => (id(a) < id(b) ? -1 : id(a) > id(b) ? 1 : 0));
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

const RECENT_LIMIT = 200;

/** Thread keys, most recently opened first. */
export function recordRecent(recent: readonly string[], key: string): readonly string[] {
  return recent[0] === key
    ? recent
    : [key, ...recent.filter((entry) => entry !== key)].slice(0, RECENT_LIMIT);
}

/**
 * Where a click on a project lands: the tab opened last, or the first one. A thread's own
 * `lastVisitedAt` marks the last answer read, not the last visit, so it cannot tell.
 */
export function resolveProjectLandingKey(
  tabKeys: readonly string[],
  recent: readonly string[],
): string | null {
  const shown = new Set(tabKeys);
  return recent.find((key) => shown.has(key)) ?? tabKeys[0] ?? null;
}

/** The fullest window of the account, which is the one that stops work first. */
export function highestUsedPercent(
  windows: ReadonlyArray<{ readonly usedPercent: number }>,
): number | null {
  if (windows.length === 0) return null;
  return Math.round(Math.max(...windows.map((window) => window.usedPercent)));
}
