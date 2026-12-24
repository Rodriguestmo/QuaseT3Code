import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { Columns2Icon, HistoryIcon, PlusIcon, XIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { isCommandPaletteOpen } from "../../commandPaletteBus";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { useStableCallback } from "../../hooks/useStableCallback";
import { isRightPanelOpen, useRightPanelStore } from "../../rightPanelStore";
import { registerCommands } from "../../shortcuts/dispatcher";
import { isAppModalPage } from "../sidebar/mainAppLocation";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { closeTab, moveTab, reopenTab } from "./projectRail.logic";
import { ThreadStatusDot } from "./ThreadStatusDot";
import {
  tabsOfProject,
  useOpenThread,
  useProjectThreads,
  useThreadTabsState,
  type RailThread,
} from "./useProjectThreads";

const TAB_DRAG_TYPE = "application/x-thread-tab";

// Closed popups can stay mounted, so only open ones count.
const OPEN_DIALOG_SELECTOR =
  '[data-slot="dialog-popup"][data-open],[data-slot="alert-dialog-popup"][data-open],[data-slot="sheet-popup"][data-open]';

/**
 * The open project's threads as tabs. `current` is the chat header's own title, so rename and the
 * thread menu keep working in the active tab. A thread that is not in the project's list, such as
 * an agent's subtask, shows `fallback`, the stock breadcrumb with its way back.
 */
export function ThreadTabs({
  current,
  fallback,
}: {
  readonly current: ReactNode;
  readonly fallback: ReactNode;
}) {
  const gt = useGT();
  const openThread = useOpenThread();
  const handleNewThread = useNewThreadHandler();
  const { activeProject, activeKey, isDraft } = useProjectThreads();
  const [state, setState] = useThreadTabsState();
  const [dragged, setDragged] = useState<string | null>(null);
  const router = useRouter();

  const tabs = activeProject === null ? [] : tabsOfProject(activeProject, state, activeKey);
  const activeTab = tabs.find((tab) => tab.key === activeKey);
  const tabKeys = tabs.map((tab) => tab.key);
  const newThread = () => {
    if (activeProject === null) return;
    const { group } = activeProject;
    void handleNewThread(scopeProjectRef(group.environmentId, group.id));
  };
  const open = (tab: RailThread) => {
    setState((value) => reopenTab(value, tab.key));
    openThread(tab.ref);
  };
  const close = (tab: RailThread) => {
    const result = closeTab(state, tabKeys, tab.key);
    setState(result.state);
    if (tab.key !== activeKey) return;
    const next = tabs.find((entry) => entry.key === result.nextKey);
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
      document.querySelector(OPEN_DIALOG_SELECTOR) !== null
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
    <div className="flex min-w-0 flex-1 items-center gap-1 pr-24">
      <div
        role="list"
        aria-label={gt`Threads`}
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
                "group/thread-tab relative flex h-7 max-w-52 min-w-20 items-center gap-1.5 rounded-md pl-2.5 text-sm",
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
                    else open(tab);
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
                  // Over the end of the title, so a resting tab is only as wide as its text.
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
            className="flex h-7 max-w-52 min-w-20 items-center rounded-md bg-accent px-2.5 text-sm text-foreground ring-1 ring-border ring-inset"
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
      {activeProject.settled.length > 0 ? (
        <Popover>
          <PopoverTrigger
            render={
              <Button
                size="icon-sm"
                variant="ghost-muted"
                aria-label={gt`Settled threads`}
                title={gt`Settled threads`}
              />
            }
          >
            <HistoryIcon />
          </PopoverTrigger>
          <PopoverPopup aria-label={gt`Settled threads`} align="start" width="md" padding="compact">
            <h2 className="px-2 pb-1 text-sm font-medium">{gt`Settled threads`}</h2>
            <ul className="flex max-h-80 flex-col gap-px overflow-y-auto">
              {activeProject.settled.map((entry) => (
                <li key={entry.key}>
                  <button
                    type="button"
                    onClick={() => open(entry)}
                    dir={textDirection(entry.thread.title)}
                    className="w-full cursor-pointer truncate rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    {entry.thread.title}
                  </button>
                </li>
              ))}
            </ul>
          </PopoverPopup>
        </Popover>
      ) : null}
    </div>
  );
}
