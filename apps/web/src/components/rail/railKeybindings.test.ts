import {
  compileResolvedKeybindingsConfig,
  DEFAULT_RESOLVED_KEYBINDINGS,
} from "@t3tools/shared/keybindings";
import { expect, it } from "vite-plus/test";

import { resolveShortcutCommand } from "../../keybindings";
import { buildKeybindingRows } from "../settings/KeybindingsSettings.logic";
import { withRailKeybindings } from "./railKeybindings";

const press = (key: string, modifiers: { metaKey?: boolean; ctrlKey?: boolean }) => ({
  type: "keydown",
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: true,
  ...modifiers,
});
const options = { platform: "MacIntel", context: { terminalFocus: false, editableFocus: false } };

it("adds the Claude Code keys over the defaults", () => {
  const config = withRailKeybindings(DEFAULT_RESOLVED_KEYBINDINGS);
  expect(resolveShortcutCommand(press("d", { metaKey: true }), config, options)).toBe(
    "diff.toggle",
  );
  expect(resolveShortcutCommand(press("b", { metaKey: true }), config, options)).toBe(
    "preview.toggle",
  );
  expect(resolveShortcutCommand(press("Tab", { ctrlKey: true }), config, options)).toBe(
    "thread.recent.previous",
  );
});

it("recognises defaults whose fields arrive in another order", () => {
  const reordered = DEFAULT_RESOLVED_KEYBINDINGS.map(
    (binding) => Object.fromEntries(Object.entries(binding).toReversed()) as typeof binding,
  );
  expect(
    resolveShortcutCommand(press("d", { metaKey: true }), withRailKeybindings(reordered), options),
  ).toBe("diff.toggle");
});

it("keeps a key the user bound to something else", () => {
  const config = withRailKeybindings([
    ...DEFAULT_RESOLVED_KEYBINDINGS,
    ...compileResolvedKeybindingsConfig([{ key: "mod+shift+d", command: "thread.pin" }]),
  ]);
  expect(resolveShortcutCommand(press("d", { metaKey: true }), config, options)).toBe("thread.pin");
});

type Rule = Parameters<typeof compileResolvedKeybindingsConfig>[0][number];
const pressD = (rules: readonly Rule[], replaced?: string) => {
  const config = withRailKeybindings([
    ...DEFAULT_RESOLVED_KEYBINDINGS.filter((binding) => binding.command !== replaced),
    ...compileResolvedKeybindingsConfig(rules),
  ]);
  return resolveShortcutCommand(press("d", { metaKey: true }), config, options);
};
const stock = { key: "mod+d", command: "diff.toggle", when: "!terminalFocus" } as const;

it("steps back when the user changes or unassigns the rail's key", () => {
  const unassigned = { key: "mod+shift+d", command: "diff.toggle", when: "false" } as const;
  const moved = { key: "mod+shift+e", command: "diff.toggle" } as const;
  expect(pressD([stock, unassigned], "diff.toggle")).toBe("composer.dictation");
  expect(pressD([stock, moved], "diff.toggle")).toBe("composer.dictation");
});

it("stays when the user changes the stock key or unassigns the stock command on its key", () => {
  expect(pressD([{ ...stock, when: "false" }], "diff.toggle")).toBe("diff.toggle");
  expect(pressD([{ ...stock, key: "mod+alt+d" }], "diff.toggle")).toBe("diff.toggle");
  const dictation = { key: "mod+shift+d", command: "composer.dictation", when: "false" } as const;
  expect(pressD([dictation], "composer.dictation")).toBe("diff.toggle");
  const split = { key: "mod+shift+d", command: "terminal.splitVertical" } as const;
  expect(pressD([{ ...split, when: "terminalFocus && isDesktop" }])).toBe("diff.toggle");
});

it("offers unassign, not remove, for the rail's own keys", () => {
  const rows = buildKeybindingRows(withRailKeybindings(DEFAULT_RESOLVED_KEYBINDINGS), "MacIntel");
  const row = rows.find((entry) => entry.command === "diff.toggle" && entry.key === "mod+shift+d");
  expect(row?.source).toBe("Default");
});
