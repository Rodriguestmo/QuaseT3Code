import { useAtomValue } from "@effect/atom-react";
import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId } from "@t3tools/contracts";
import { limitsNotice } from "@t3tools/shared/usageLimitsCopy";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import { InboxIcon, PlusIcon, SearchIcon, SettingsIcon, SquarePenIcon } from "lucide-react";
import { useEffect, type ReactNode } from "react";

import { isTerminalFocused } from "~/lib/terminalFocus";
import { cn, isMacPlatform } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { isElectron } from "../../env";
import { isCommandPaletteOpen, openCommandPalette } from "../../commandPaletteBus";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useStableCallback } from "../../hooks/useStableCallback";
import {
  hasCommandForKeyDown,
  isInsideKeybindingCapture,
  registerCommands,
} from "../../shortcuts/dispatcher";
import { usePrimaryEnvironmentId } from "../../state/environments";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "../../state/server";
import { TYPE_TO_FOCUS_FLOATING_LAYER_SELECTOR } from "../chat/composerFocusRedirect";
import { ProjectFavicon } from "../ProjectFavicon";
import { providerClients } from "../settings/providerDriverMeta";
import { SidebarUpdatePill } from "../sidebar/SidebarUpdatePill";
import { Button } from "../ui/button";
import { Popover, PopoverClose, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { SidebarMenu, useSidebarMobile } from "../ui/sidebar";
import { LimitWindows } from "../usage/UsageLimits";
import { highestUsedPercent, needsYou, resolveProjectLandingKey } from "./projectRail.logic";
import { ThreadStatusDot } from "./ThreadStatusDot";
import {
  tabsOfProject,
  useOpenThread,
  useProjectThreads,
  useRecentThreads,
  useThreadTabsState,
  type RailProject,
} from "./useProjectThreads";

function RailButton({
  label,
  onClick,
  children,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <SharedTooltipTrigger
      render={<Button aria-label={label} onClick={onClick} size="icon" variant="ghost-muted" />}
      label={label}
      side="right"
    >
      {children}
    </SharedTooltipTrigger>
  );
}

function RailDivider() {
  return <div aria-hidden className="my-1 w-6 shrink-0 border-t border-sidebar-border" />;
}

function ProjectButton({
  project,
  active,
  onOpen,
}: {
  readonly project: RailProject;
  readonly active: boolean;
  readonly onOpen: () => void;
}) {
  const { group } = project;
  return (
    <SharedTooltipTrigger
      render={
        <button
          type="button"
          aria-label={group.displayName}
          aria-current={active ? "page" : undefined}
          onClick={onOpen}
          className={cn(
            "relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            active ? "bg-sidebar-row-active" : "hover:bg-sidebar-row-hover",
          )}
        />
      }
      label={<span dir={textDirection(group.displayName)}>{group.displayName}</span>}
      side="right"
    >
      <ProjectFavicon
        project={group}
        fallbackProjects={groupIconFallbacks(group.memberProjects, group)}
        className="size-4.5"
      />
      <ThreadStatusDot
        threads={project.threads}
        className="absolute top-1 right-1 ring-2 ring-sidebar"
      />
    </SharedTooltipTrigger>
  );
}

/** Every thread that stopped to wait for the user, in one list. */
function NeedsYouButton({ projects }: { readonly projects: readonly RailProject[] }) {
  const gt = useGT();
  const openThread = useOpenThread();
  const waiting = projects.flatMap((project) =>
    project.threads
      .filter((entry) => needsYou(entry.status))
      .map((entry) => ({ entry, projectName: project.group.displayName })),
  );
  const label = gt`Waiting on you`;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            aria-label={waiting.length > 0 ? `${label}: ${waiting.length}` : label}
            title={label}
            size="icon"
            variant="ghost-muted"
          />
        }
      >
        <InboxIcon />
        {waiting.length > 0 ? (
          <span
            aria-hidden
            className="absolute top-0 right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-warning px-1 text-3xs font-semibold text-background tabular-nums"
          >
            {waiting.length}
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverPopup aria-label={label} side="right" align="start" width="md" padding="compact">
        <h2 className="px-2 pb-1 text-sm font-medium">{label}</h2>
        {waiting.length === 0 ? (
          <p className="px-2 py-1 text-sm text-muted-foreground">
            <T>No thread needs you right now.</T>
          </p>
        ) : (
          <ul className="flex flex-col gap-px">
            {waiting.map(({ entry, projectName }) => (
              <li key={entry.key}>
                <PopoverClose
                  render={
                    <button
                      type="button"
                      className="flex w-full cursor-pointer flex-col rounded-md px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    />
                  }
                  onClick={() => openThread(entry.ref)}
                >
                  <span className="w-full truncate text-sm" dir={textDirection(entry.thread.title)}>
                    {entry.thread.title}
                  </span>
                  <span className="w-full truncate text-xs text-muted-foreground" dir="auto">
                    {projectName}
                  </span>
                </PopoverClose>
              </li>
            ))}
          </ul>
        )}
      </PopoverPopup>
    </Popover>
  );
}

const RING_LENGTH = 2 * Math.PI * 7;

/** How close the busiest account is to its limit; the popup lists every account. */
function UsageRingButton({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const providers =
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? EMPTY_SERVER_PROVIDERS;
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const accounts = providers.flatMap((provider) =>
    provider.usageLimits === undefined
      ? []
      : [{ provider, limits: provider.usageLimits, notice: limitsNotice(provider.usageLimits, m) }],
  );
  const used = highestUsedPercent(
    accounts.flatMap((account) => (account.notice === null ? account.limits.windows : [])),
  );
  const label = gt`Usage limits`;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            aria-label={used === null ? label : `${label}: ${used}%`}
            title={label}
            size="icon"
            variant="ghost-muted"
          />
        }
      >
        <svg aria-hidden viewBox="0 0 18 18" className="size-4.5 -rotate-90" fill="none">
          <circle cx="9" cy="9" r="7" strokeWidth="2" className="stroke-current opacity-25" />
          {used === null ? null : (
            <circle
              cx="9"
              cy="9"
              r="7"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray={`${(RING_LENGTH * used) / 100} ${RING_LENGTH}`}
              className={
                used >= 90 ? "stroke-error" : used >= 80 ? "stroke-warning" : "stroke-info"
              }
            />
          )}
        </svg>
      </PopoverTrigger>
      <PopoverPopup aria-label={label} side="right" align="end" width="lg" padding="compact">
        <h2 className="px-1 pb-2 text-sm font-medium">{label}</h2>
        <div className="flex flex-col gap-3 px-1">
          {accounts.map(({ provider, limits, notice }) => (
            <div key={provider.instanceId} className="flex min-w-0 flex-col gap-1">
              <span className="truncate text-xs font-medium" dir="auto">
                {provider.displayName ??
                  providerClients.get(provider.driver)?.label ??
                  provider.instanceId}
              </span>
              {notice === null ? (
                <LimitWindows
                  compact
                  driver={provider.driver}
                  accentColor={provider.accentColor}
                  windows={limits.windows}
                  now={now}
                />
              ) : (
                <span className="text-xs text-muted-foreground">{notice}</span>
              )}
            </div>
          ))}
          <div>
            <PopoverClose
              render={<Button size="xs" variant="ghost" />}
              onClick={() => void navigate({ to: "/usage" })}
            >
              <T>Open Usage</T>
            </PopoverClose>
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}

/**
 * The projects as a slim column that is always on screen. Threads live in the tabs above the chat;
 * the full sidebar still opens beside this column for search, shelves and settings.
 */
export function ProjectRail() {
  const gt = useGT();
  const navigate = useNavigate();
  const openThread = useOpenThread();
  const handleNewThread = useNewThreadHandler();
  const { projects, activeProject, activeKey } = useProjectThreads();
  const [tabsState] = useThreadTabsState();
  const [recent] = useRecentThreads();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const { isMobile } = useSidebarMobile();

  const openShortcutList = useStableCallback(() => void navigate({ to: "/settings/keybindings" }));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers the shortcut list key with the window's dispatcher while the rail is mounted
  useEffect(
    () =>
      registerCommands(
        {},
        {
          onKeyDown: (event) => {
            const isMac = isMacPlatform(navigator.platform);
            if (
              event.key !== "/" ||
              event.altKey ||
              event.isComposing ||
              event.repeat ||
              event.metaKey !== isMac ||
              event.ctrlKey === isMac ||
              isTerminalFocused() ||
              isInsideKeybindingCapture(event.target) ||
              isCommandPaletteOpen() ||
              document.querySelector(TYPE_TO_FOCUS_FLOATING_LAYER_SELECTOR) !== null ||
              // The user gave this key to a command of their own.
              hasCommandForKeyDown(event)
            )
              return false;
            event.preventDefault();
            openShortcutList();
          },
        },
      ),
    [openShortcutList],
  );

  const newThreadIn = (project: RailProject) =>
    void handleNewThread(scopeProjectRef(project.group.environmentId, project.group.id));
  const openProject = (project: RailProject) => {
    const shown = new Set(tabsOfProject(project, tabsState, activeKey).map((tab) => tab.key));
    const open = [...project.threads, ...project.parked].filter((entry) => shown.has(entry.key));
    // With every tab closed, the project still opens on its own work, not on an empty draft.
    const candidates = open.length > 0 ? open : project.threads;
    const key = resolveProjectLandingKey(
      candidates.map((entry) => entry.key),
      recent,
    );
    const target = candidates.find((entry) => entry.key === key);
    if (target) openThread(target.ref);
    else newThreadIn(project);
  };

  return (
    <nav
      aria-label={gt`Projects`}
      data-project-rail=""
      className="relative z-20 hidden w-(--project-rail-width) shrink-0 flex-col items-center gap-1 border-r border-sidebar-border bg-sidebar pt-(--workspace-topbar-height) pb-2 text-sidebar-foreground md:flex"
    >
      <div
        aria-hidden
        className={cn(
          // Also hides the border here, which would run through the macOS window buttons.
          "absolute top-0 -right-px left-0 h-(--workspace-topbar-height) bg-sidebar",
          isElectron && "drag-region",
        )}
      />
      <RailButton label={gt`Search`} onClick={() => openCommandPalette()}>
        <SearchIcon />
      </RailButton>
      <RailButton
        label={gt`New thread`}
        onClick={() =>
          activeProject ? newThreadIn(activeProject) : openCommandPalette({ open: "new-thread-in" })
        }
      >
        <SquarePenIcon />
      </RailButton>
      <NeedsYouButton projects={projects} />
      <RailDivider />
      <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none]">
        {projects.map((project) => (
          <ProjectButton
            key={project.group.projectKey}
            project={project}
            active={project === activeProject}
            onOpen={() => openProject(project)}
          />
        ))}
        <RailButton
          label={gt`Add project`}
          onClick={() => openCommandPalette({ open: "add-project" })}
        >
          <PlusIcon />
        </RailButton>
      </div>
      <RailDivider />
      {primaryEnvironmentId === null ? null : (
        <UsageRingButton environmentId={primaryEnvironmentId} />
      )}
      {/* The rail is hidden on narrow windows, where the sidebar shows it. */}
      {isMobile ? null : (
        <SidebarMenu className="w-auto items-center empty:hidden">
          <SidebarUpdatePill />
        </SidebarMenu>
      )}
      <RailButton label={gt`Settings`} onClick={() => void navigate({ to: "/settings" })}>
        <SettingsIcon />
      </RailButton>
    </nav>
  );
}
