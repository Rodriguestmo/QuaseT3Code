import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { partitionThreadList } from "@t3tools/client-runtime/state/thread-list";
import { resolveThreadListRowStatus } from "@t3tools/client-runtime/state/thread-status";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useRouter } from "@tanstack/react-router";
import * as Schema from "effect/Schema";

import { useHandleNewThread } from "../../hooks/useHandleNewThread";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useSidebarProjectGroups } from "../../hooks/useSidebarProjectGroups";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { useDelegatedUnderParent, useQuietThreadShells } from "../../state/entities";
import { buildThreadRouteParams } from "../../threadRoutes";
import { useUiStateStore } from "../../uiStateStore";
import { groupSidebarThreadsByProject, resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { EMPTY_THREAD_TABS, needsYou, resolveTabKeys } from "./projectRail.logic";

export interface RailThread {
  readonly key: string;
  readonly ref: ScopedThreadRef;
  /** `lastVisitedAt` falls back to this device's own record on older servers. */
  readonly thread: Omit<EnvironmentThreadShell, "lastVisitedAt"> & {
    readonly lastVisitedAt: string | undefined;
  };
  readonly status: ReturnType<typeof resolveThreadListRowStatus>;
}

export interface RailProject {
  readonly group: SidebarProjectSnapshot;
  readonly threads: readonly RailThread[];
  readonly settled: readonly RailThread[];
}

const ThreadTabs = Schema.Struct({
  order: Schema.Array(Schema.String),
  closed: Schema.Array(Schema.String),
});

export function useThreadTabsState() {
  return useLocalStorage("quaset3code:thread-tabs", EMPTY_THREAD_TABS, ThreadTabs);
}

/** Every project with its open and settled threads, plus the project on screen. */
export function useProjectThreads() {
  const groups = useSidebarProjectGroups();
  const shells = useQuietThreadShells();
  const delegatedUnderParent = useDelegatedUnderParent();
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const { activeThread, activeDraftThread, routeThreadRef, routeDraftId } = useHandleNewThread();
  // Snoozed threads come back on the minute.
  const now = `${useNowMinute()}:00Z`;

  const partition = partitionThreadList({
    threads: shells,
    now,
    scopedProjectKeys: null,
    delegatedUnderParent,
    sortActiveBySend: true,
  });
  const toRailThread = (thread: EnvironmentThreadShell): RailThread => {
    const ref = scopeThreadRef(thread.environmentId, thread.id);
    const key = scopedThreadKey(ref);
    const visited = {
      ...thread,
      lastVisitedAt: resolveThreadLastVisitedAt(thread.lastVisitedAt, localLastVisitedAtById[key]),
    };
    return { key, ref, thread: visited, status: resolveThreadListRowStatus(visited) };
  };
  const settledByProject = new Map(
    groupSidebarThreadsByProject(groups, partition.settledThreads, () => false).map((folder) => [
      folder.group.projectKey,
      folder.threads,
    ]),
  );
  const projects = groupSidebarThreadsByProject(
    groups,
    [...partition.pinnedThreads, ...partition.activeThreads],
    (group) => !group.archived,
  ).map(({ group, threads }): RailProject => ({
    group,
    threads: threads.map(toRailThread),
    settled: (settledByProject.get(group.projectKey) ?? []).map(toRailThread),
  }));

  const viewed = activeThread ?? activeDraftThread;
  const activeProject =
    viewed == null
      ? null
      : (projects.find((project) =>
          project.group.memberProjectRefs.some(
            (ref) =>
              ref.environmentId === viewed.environmentId && ref.projectId === viewed.projectId,
          ),
        ) ?? null);
  return {
    projects,
    activeProject,
    activeKey: routeThreadRef === null ? null : scopedThreadKey(routeThreadRef),
    isDraft: routeDraftId !== null,
  };
}

/** A project's tabs in order. A settled thread gets a tab only while it is open. */
export function tabsOfProject(
  project: RailProject,
  state: Parameters<typeof resolveTabKeys>[0]["state"],
  activeKey: string | null,
): RailThread[] {
  const openSettled = project.settled.filter((entry) => entry.key === activeKey);
  const threads = [...project.threads, ...openSettled];
  const byKey = new Map(threads.map((entry) => [entry.key, entry] as const));
  return resolveTabKeys({
    threadKeys: threads.map((entry) => entry.key),
    state,
    activeKey,
    attentionKeys: new Set(
      threads.filter((entry) => needsYou(entry.status)).map((entry) => entry.key),
    ),
  }).flatMap((key) => byKey.get(key) ?? []);
}

export function useOpenThread() {
  const router = useRouter();
  return (ref: ScopedThreadRef) =>
    void router.navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(ref),
    });
}
