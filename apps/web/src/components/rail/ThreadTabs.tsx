import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { Columns2Icon, HistoryIcon, PlusIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { isCommandPaletteOpen } from "../../commandPaletteBus";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { useStableCallback } from "../../hooks/useStableCallback";
import { isRightPanelOpen, useRightPanelStore } from "../../rightPanelStore";
import { isElectron } from "../../env";
import { registerCommands } from "../../shortcuts/dispatcher";
import { isRightPanelShortcutBlockedByContextMenu } from "../../shortcuts/rightPanelShortcuts";
import { TYPE_TO_FOCUS_FLOATING_LAYER_SELECTOR } from "../chat/composerFocusRedirect";
import { isAppModalPage } from "../sidebar/mainAppLocation";
import { Button } from "../ui/button";
import { Popover, PopoverClose, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { closeTab, moveTab, recordRecent, reopenTab } from "./projectRail.logic";
import { ThreadStatusDot } from "./ThreadStatusDot";
import {
  tabsOfProject,
  useOpenThread,
  useProjectThreads,
  useRecentThreads,
  useThreadTabsState,
  type RailThread,
} from "./useProjectThreads";

const TAB_DRAG_TYPE = "application/x-thread-tab";

/**
 * The open project's threads as tabs. `current` is the chat header's own title, so rename and the
 * thread menu keep working in the active tab. A thread that is not in the project's list, such as
 * an agent's subtask, shows `fallback`, the stock breadcrumb with its way back.
 */
export function ThreadTabs({
  current,
  fallback,
  rightPanelOpen,
}: {
  readonly current: ReactNode;
  readonly fallback: ReactNode;
  /** The panel then holds the window controls, so the tabs reserve less room. */
  readonly rightPanelOpen: boolean;
}) {
  const gt = useGT();
  const openThread = useOpenThread();
  const handleNewThread = useNewThreadHandler();
  const { activeProject, activeKey, isDraft } = useProjectThreads();
  const [state, setState] = useThreadTabsState();
  const [dragged, setDragged] = useState<string | null>(null);
  const router = useRouter();
  const stripRef = useRef<HTMLDivElement>(null);

  const tabs = activeProject === null ? [] : tabsOfProject(activeProject, state, activeKey);
  const activeTab = tabs.find((tab) => tab.key === activeKey);
  const tabKeys = tabs.map((tab) => tab.key);
  const newThread = () => {
    if (activeProject === null) return;
    const { group } = activeProject;
    void handleNewThread(scopeProjectRef(group.environmentId, group.id));
  };
  const shownKeys = new Set(tabKeys);
  // Every thread without a tab stays one click away, closed ones first.
  const otherThreads =
    activeProject === null
      ? []
      : [...activeProject.threads, ...activeProject.parked].filter(
          (entry) => !shownKeys.has(entry.key),
        );
  const [, setRecent] = useRecentThreads();
  const showTab = useStableCallback((key: string) => {
    setState((value) => reopenTab(value, key));
    setRecent((value) => recordRecent(value, key));
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a thread opened from anywhere (search, sidebar, shortcut) gets its saved tab back; keyed on the route, so closing the open tab is not undone
  useEffect(() => {
    if (activeKey !== null) showTab(activeKey);
  }, [activeKey, showTab]);
  const shownTabKey = isDraft ? "draft" : (activeTab?.key ?? null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scrolls the strip's DOM to the tab of the thread just opened, which can sit past either edge
  useEffect(() => {
    if (shownTabKey === null) return;
    stripRef.current
      ?.querySelector('[role="listitem"]:has([aria-current]),[role="listitem"][aria-current]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [shownTabKey]);
  const close = (tab: RailThread) => {
    const { nextKey } = closeTab(state, tabKeys, tab.key);
    // A parked thread has a tab only while open, so there is nothing to remember.
    if (!activeProject?.parked.some((entry) => entry.key === tab.key))
      setState((value) => closeTab(value, tabKeys, tab.key).state);
    if (tab.key !== activeKey) return;
    const next = tabs.find((entry) => entry.key === nextKey);
    if (next) openThread(next.ref);
    else newThread();
  };
  // Only threads of the same machine can share a window.
  const canOpenBeside = (tab: RailThread) =>
    activeTab !== undefined &&
    tab.key !== activeKey &&
    tab.ref.environmentId === activeTab.ref.environmentId;
  const openBeside = (tab: RailThread) => {
    if (activeTab) useRightPanelStore.getState().openThread(activeTab.ref, tab.ref.threadId);
  };
  // The right panel's own tab closes first, as it does without thread tabs.
  const closeActiveTab = useStableCallback(() => {
    if (
      activeTab === undefined ||
      isRightPanelOpen(activeTab.ref) ||
      isCommandPaletteOpen() ||
      isAppModalPage(router.state.location.pathname) ||
      isRightPanelShortcutBlockedByContextMenu("rightPanel.close") ||
      document.querySelector(TYPE_TO_FOCUS_FLOATING_LAYER_SELECTOR) !== null
    )
      return false;
    close(activeTab);
    return true;
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers the close shortcut with the window's dispatcher while the tabs are mounted
  useEffect(
    () =>
      registerCommands({
        "rightPanel.close": (event) => {
          if (event.repeat || !closeActiveTab()) return false;
          event.preventDefault();
        },
      }),
    [closeActiveTab],
  );

  if (activeProject === null || (!isDraft && activeTab === undefined)) return fallback;

  return (
    <div
      className={cn("flex min-w-0 flex-1 items-center gap-1", rightPanelOpen ? "pr-10" : "pr-24")}
    >
      <div
        ref={stripRef}
        role="list"
        aria-label={gt`Threads`}
        data-drag-region-clipped-no-drag={isElectron ? "" : undefined}
        className="flex min-w-0 items-center gap-0.5 overflow-x-auto [-webkit-app-region:no-drag] [scrollbar-width:none]"
      >
        {tabs.map((tab) => {
          const active = tab.key === activeKey;
          return (
            <div
              key={tab.key}
              role="listitem"
              draggable
              data-thread-tab={tab.key}
              onDragStart={(event) => {
                // Selecting text in the rename field is not a tab drag.
                if (document.activeElement?.matches("[data-thread-tab] input")) {
                  event.preventDefault();
                  return;
                }
                event.dataTransfer.setData(TAB_DRAG_TYPE, "");
                event.dataTransfer.effectAllowed = "move";
                setDragged(tab.key);
              }}
              onDragEnd={() => setDragged(null)}
              onDragOver={(event) => {
                if (dragged === null || !event.dataTransfer.types.includes(TAB_DRAG_TYPE)) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }}
              onDrop={(event) => {
                if (dragged === null || !event.dataTransfer.types.includes(TAB_DRAG_TYPE)) return;
                event.preventDefault();
                setState((value) => moveTab(value, tabKeys, dragged, tab.key));
                setDragged(null);
              }}
              onAuxClick={(event) => {
                if (event.button === 1) close(tab);
              }}
              className={cn(
                "group/thread-tab relative flex h-7 max-w-52 min-w-28 shrink-0 items-center gap-1.5 rounded-md pl-2.5 text-sm",
                active
                  ? "bg-accent pr-1 text-foreground ring-1 ring-border ring-inset"
                  : "pr-2.5 text-muted-foreground hover:bg-accent hover:text-foreground",
                dragged === tab.key && "opacity-50",
              )}
            >
              <ThreadStatusDot threads={[tab]} />
              {active ? (
                <div aria-current="page" className="flex min-w-0 flex-1">
                  {current}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={(event) => {
                    if (event.altKey && canOpenBeside(tab)) openBeside(tab);
                    else openThread(tab.ref);
                  }}
                  dir={textDirection(tab.thread.title)}
                  className="h-full min-w-0 flex-1 cursor-pointer truncate rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {tab.thread.title}
                </button>
              )}
              <span
                className={cn(
                  "flex shrink-0",
                  // Over the end of the title, so a resting tab is only as wide as its text. The tab's
                  // minimum width keeps its middle free, where a click means "open this thread".
                  !active &&
                    "absolute right-1 rounded-sm bg-accent opacity-0 focus-within:opacity-100 group-hover/thread-tab:opacity-100",
                )}
              >
                {canOpenBeside(tab) ? (
                  <SharedTooltipTrigger
                    render={
                      <Button
                        size="icon-micro"
                        variant="ghost-muted"
                        aria-label={gt`Open ${{ title: tab.thread.title }} beside this thread`}
                        onClick={() => openBeside(tab)}
                      />
                    }
                    label={gt`Open beside this thread`}
                  >
                    <Columns2Icon />
                  </SharedTooltipTrigger>
                ) : null}
                <Button
                  size="icon-micro"
                  variant="ghost-muted"
                  aria-label={gt`Close tab ${{ title: tab.thread.title }}`}
                  onClick={() => close(tab)}
                >
                  <XIcon />
                </Button>
              </span>
            </div>
          );
        })}
        {isDraft ? (
          <div
            role="listitem"
            aria-current="page"
            className="flex h-7 max-w-52 min-w-16 shrink-0 items-center rounded-md bg-accent px-2.5 text-sm text-foreground ring-1 ring-border ring-inset"
          >
            {current}
          </div>
        ) : null}
      </div>
      <SharedTooltipTrigger
        render={
          <Button
            size="icon-sm"
            variant="ghost-muted"
            aria-label={gt`New thread`}
            onClick={newThread}
          />
        }
        label={gt`New thread`}
      >
        <PlusIcon />
      </SharedTooltipTrigger>
      {otherThreads.length > 0 ? (
        <Popover>
          <PopoverTrigger
            render={
              <Button
                size="icon-sm"
                variant="ghost-muted"
                aria-label={gt`Recent threads`}
                title={gt`Recent threads`}
              />
            }
          >
            <HistoryIcon />
          </PopoverTrigger>
          <PopoverPopup aria-label={gt`Recent threads`} align="start" width="md" padding="compact">
            <h2 className="px-2 pb-1 text-sm font-medium">{gt`Recent threads`}</h2>
            <ul className="flex max-h-80 flex-col gap-px overflow-y-auto">
              {otherThreads.map((entry) => (
                <li key={entry.key}>
                  <PopoverClose
                    render={
                      <button
                        type="button"
                        className="w-full cursor-pointer truncate rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      />
                    }
                    onClick={() => openThread(entry.ref)}
                    dir={textDirection(entry.thread.title)}
                  >
                    {entry.thread.title}
                  </PopoverClose>
                </li>
              ))}
            </ul>
          </PopoverPopup>
        </Popover>
      ) : null}
    </div>
  );
}
