import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { partitionThreadList } from "@t3tools/client-runtime/state/thread-list";
import { resolveThreadListRowStatus } from "@t3tools/client-runtime/state/thread-status";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useRouter } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { createContext, createElement, use, type ReactNode } from "react";

import { useComposerDraftStore } from "../../composerDraftStore";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useShownThreadRouteTarget } from "../../hooks/useShownThreadRouteTarget";
import { useSidebarProjectGroups } from "../../hooks/useSidebarProjectGroups";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import {
  useDelegatedUnderParent,
  useQuietThreadShell,
  useQuietThreadShells,
} from "../../state/entities";
import { buildThreadRouteParams } from "../../threadRoutes";
import { useUiStateStore } from "../../uiStateStore";
import {
  groupSidebarThreadsByProject,
  resolveThreadLastVisitedAt,
  useSnoozeWakeClock,
} from "../Sidebar.logic";
import { byCreation, EMPTY_THREAD_TABS, needsYou, resolveTabKeys } from "./projectRail.logic";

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
  /** Pinned first, then by latest message sent. */
  readonly threads: readonly RailThread[];
  /** Snoozed and settled threads, which get a tab only while open. */
  readonly parked: readonly RailThread[];
}

const ThreadTabs = Schema.Struct({
  order: Schema.Array(Schema.String),
  closed: Schema.Array(Schema.String),
});

export function useThreadTabsState() {
  return useLocalStorage("quaset3code:thread-tabs", EMPTY_THREAD_TABS, ThreadTabs);
}

const NO_VISITS: Readonly<Record<string, string>> = {};

function useProjectThreadsValue() {
  const groups = useSidebarProjectGroups();
  const shells = useQuietThreadShells();
  const delegatedUnderParent = useDelegatedUnderParent();
  // Older servers do not send visits. Only then follow this device's record, which changes often.
  const needsLocalVisits = shells.some((shell) => shell.lastVisitedAt === undefined);
  const localLastVisitedAtById = useUiStateStore((state) =>
    needsLocalVisits ? state.threadLastVisitedAtById : NO_VISITS,
  );
  // Settings and Usage open over a thread, which stays the active one behind them.
  const { shownTarget } = useShownThreadRouteTarget();
  const routeThreadRef = shownTarget?.kind === "server" ? shownTarget.threadRef : null;
  const activeThread = useQuietThreadShell(routeThreadRef);
  const activeDraftThread = useComposerDraftStore((store) =>
    shownTarget === null
      ? null
      : shownTarget.kind === "server"
        ? store.getDraftThread(shownTarget.threadRef)
        : store.getDraftSession(shownTarget.draftId),
  );
  const now = new Date(useSnoozeWakeClock(shells)).toISOString();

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
  const parkedByProject = new Map(
    groupSidebarThreadsByProject(
      groups,
      [...partition.snoozedThreads, ...partition.settledThreads],
      () => false,
    ).map((folder) => [folder.group.projectKey, folder.threads]),
  );
  const projects = groupSidebarThreadsByProject(
    groups,
    [...partition.pinnedThreads, ...partition.activeThreads],
    (group) => !group.archived,
  ).map(({ group, threads }): RailProject => ({
    group,
    threads: threads.map(toRailThread),
    parked: (parkedByProject.get(group.projectKey) ?? []).map(toRailThread),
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
    isDraft: shownTarget?.kind === "draft",
    draftRef:
      shownTarget?.kind === "draft" && activeDraftThread
        ? scopeThreadRef(activeDraftThread.environmentId, activeDraftThread.threadId)
        : null,
  };
}

const RecentThreads = Schema.Array(Schema.String);
const NO_RECENT_THREADS: readonly string[] = [];

/** Threads by last visit. Kept on disk, so a restart still opens a project where it was left. */
export function useRecentThreads() {
  return useLocalStorage("quaset3code:recent-threads", NO_RECENT_THREADS, RecentThreads);
}

type ProjectThreads = ReturnType<typeof useProjectThreadsValue>;
const ProjectThreadsContext = createContext<ProjectThreads | null>(null);

/** Works the lists out once for the rail and the tabs. */
export function ProjectThreadsProvider({ children }: { readonly children: ReactNode }) {
  return createElement(
    ProjectThreadsContext.Provider,
    { value: useProjectThreadsValue() },
    children,
  );
}

const NO_PROJECT_THREADS: ProjectThreads = {
  projects: [],
  activeProject: null,
  activeKey: null,
  isDraft: false,
  draftRef: null,
};

/** Every project with its open and parked threads, plus the project on screen. */
export function useProjectThreads(): ProjectThreads {
  // Without the rail there is no project list, so the header shows the stock title.
  return use(ProjectThreadsContext) ?? NO_PROJECT_THREADS;
}

/** A project's tabs in order. */
export function tabsOfProject(
  project: RailProject,
  state: Parameters<typeof resolveTabKeys>[0]["state"],
  activeKey: string | null,
): RailThread[] {
  const openParked = project.parked.filter((entry) => entry.key === activeKey);
  const threads = byCreation([...project.threads, ...openParked]);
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
