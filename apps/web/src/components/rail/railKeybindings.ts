import type { ResolvedKeybindingsConfig } from "@t3tools/contracts";
import {
  compileResolvedKeybindingsConfig,
  DEFAULT_RESOLVED_KEYBINDINGS,
} from "@t3tools/shared/keybindings";

import { shortcutConflictKey } from "../../keybindings";

/** Claude Code's keys for commands this app already has. */
const RAIL_KEYBINDINGS = compileResolvedKeybindingsConfig([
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

/** The last match wins, so these beat the defaults. A key the user bound themselves is left alone. */
export function withRailKeybindings(config: ResolvedKeybindingsConfig): ResolvedKeybindingsConfig {
  const defaults = new Set(DEFAULT_RESOLVED_KEYBINDINGS.map(signature));
  const customKeys = new Set(
    config
      .filter((binding) => !defaults.has(signature(binding)))
      .map((binding) => shortcutConflictKey(binding.shortcut)),
  );
  return [
    ...config,
    ...RAIL_KEYBINDINGS.filter((binding) => !customKeys.has(shortcutConflictKey(binding.shortcut))),
  ];
}
