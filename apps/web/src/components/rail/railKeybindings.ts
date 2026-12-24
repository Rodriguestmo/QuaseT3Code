import type { ResolvedKeybindingsConfig } from "@t3tools/contracts";
import {
  compileResolvedKeybindingsConfig,
  DEFAULT_RESOLVED_KEYBINDINGS,
} from "@t3tools/shared/keybindings";

/** Claude Code's keys for commands this app already has. */
const RAIL_KEYBINDINGS = compileResolvedKeybindingsConfig([
  { key: "mod+shift+d", command: "diff.toggle", when: "!terminalFocus" },
  { key: "mod+shift+b", command: "preview.toggle", when: "!terminalFocus" },
  { key: "ctrl+tab", command: "thread.recent.next" },
  { key: "ctrl+shift+tab", command: "thread.recent.previous" },
]);

const signature = (binding: ResolvedKeybindingsConfig[number]) =>
  JSON.stringify([binding.command, binding.shortcut]);
const DEFAULT_SIGNATURES = new Set(DEFAULT_RESOLVED_KEYBINDINGS.map(signature));

/** The last match wins, so these beat the defaults. A key the user bound themselves is left alone. */
export function withRailKeybindings(config: ResolvedKeybindingsConfig): ResolvedKeybindingsConfig {
  const customShortcuts = new Set(
    config
      .filter((binding) => !DEFAULT_SIGNATURES.has(signature(binding)))
      .map((binding) => JSON.stringify(binding.shortcut)),
  );
  return [
    ...config,
    ...RAIL_KEYBINDINGS.filter((binding) => !customShortcuts.has(JSON.stringify(binding.shortcut))),
  ];
}
