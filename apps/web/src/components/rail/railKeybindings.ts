import type { ResolvedKeybindingsConfig } from "@t3tools/contracts";
import {
  compileResolvedKeybindingsConfig,
  DEFAULT_RESOLVED_KEYBINDINGS,
} from "@t3tools/shared/keybindings";

import { shortcutConflictKey } from "../../keybindings";

/** Claude Code's keys for commands this app already has. */
export const RAIL_KEYBINDINGS = compileResolvedKeybindingsConfig([
  { key: "mod+shift+d", command: "diff.toggle", when: "!terminalFocus" },
  { key: "mod+shift+b", command: "preview.toggle", when: "!terminalFocus" },
  { key: "ctrl+tab", command: "thread.recent.next" },
  { key: "ctrl+shift+tab", command: "thread.recent.previous" },
]);

// Key order differs between rules compiled here and rules decoded from the server.
const sortKeys = (_key: string, value: unknown) =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => a.localeCompare(b)))
    : value;
const signature = (binding: ResolvedKeybindingsConfig[number]) =>
  [
    binding.command,
    shortcutConflictKey(binding.shortcut),
    JSON.stringify(binding.whenAst ?? null, sortKeys),
  ].join(" ");

/**
 * The last match wins, so these beat the defaults. A key or a command the user changed keeps what
 * the user chose, as an edited command replaces its defaults elsewhere.
 */
export function withRailKeybindings(config: ResolvedKeybindingsConfig): ResolvedKeybindingsConfig {
  const defaults = new Set(DEFAULT_RESOLVED_KEYBINDINGS.map(signature));
  const custom = config.filter((binding) => !defaults.has(signature(binding)));
  const customKeys = new Set(custom.map((binding) => shortcutConflictKey(binding.shortcut)));
  const customCommands = new Set(custom.map((binding) => binding.command));
  return [
    ...config,
    ...RAIL_KEYBINDINGS.filter(
      (binding) =>
        !customKeys.has(shortcutConflictKey(binding.shortcut)) &&
        !customCommands.has(binding.command),
    ),
  ];
}
