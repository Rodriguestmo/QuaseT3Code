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

const isUnassigned = ({ whenAst }: ResolvedKeybindingsConfig[number]) =>
  whenAst?.type === "identifier" && whenAst.name === "false";
/** Such a rule never meets the rail's keys that stay out of the terminal. */
const needsTerminal = (when: ResolvedKeybindingsConfig[number]["whenAst"]): boolean =>
  when?.type === "and"
    ? needsTerminal(when.left) || needsTerminal(when.right)
    : when?.type === "identifier" && when.name === "terminalFocus";
const countFor = (config: ResolvedKeybindingsConfig, command: string) =>
  config.filter((binding) => binding.command === command).length;

/**
 * The last match wins, so these beat the defaults. One steps back when the user gave its key to
 * something, changed or unassigned it, or added a key of their own to its command. Changing the
 * stock key of the same command, or unassigning the stock command on the same key, leaves it.
 */
export function withRailKeybindings(config: ResolvedKeybindingsConfig): ResolvedKeybindingsConfig {
  const defaults = new Set(DEFAULT_RESOLVED_KEYBINDINGS.map(signature));
  const custom = config.filter((binding) => !defaults.has(signature(binding)));
  return [
    ...config,
    ...RAIL_KEYBINDINGS.filter((rail) => {
      const key = shortcutConflictKey(rail.shortcut);
      return (
        countFor(config, rail.command) <= countFor(DEFAULT_RESOLVED_KEYBINDINGS, rail.command) &&
        !custom.some(
          (binding) =>
            shortcutConflictKey(binding.shortcut) === key &&
            (binding.command === rail.command ||
              !(isUnassigned(binding) || (rail.whenAst && needsTerminal(binding.whenAst)))),
        )
      );
    }),
  ];
}
