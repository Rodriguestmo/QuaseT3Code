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

it("steps back for a command the user changed or unassigned", () => {
  const withCustom = (rule: { key: "mod+shift+d" | "mod+shift+e"; when?: string }) =>
    withRailKeybindings([
      ...DEFAULT_RESOLVED_KEYBINDINGS,
      ...compileResolvedKeybindingsConfig([{ ...rule, command: "diff.toggle" }]),
    ]);
  const dictation = resolveShortcutCommand(
    press("d", { metaKey: true }),
    DEFAULT_RESOLVED_KEYBINDINGS,
    options,
  );
  expect(dictation).not.toBe("diff.toggle");
  for (const config of [
    withCustom({ key: "mod+shift+d", when: "false" }),
    withCustom({ key: "mod+shift+e" }),
  ])
    expect(resolveShortcutCommand(press("d", { metaKey: true }), config, options)).toBe(dictation);
});

it("offers unassign, not remove, for the rail's own keys", () => {
  const rows = buildKeybindingRows(withRailKeybindings(DEFAULT_RESOLVED_KEYBINDINGS), "MacIntel");
  const row = rows.find((entry) => entry.command === "diff.toggle" && entry.key === "mod+shift+d");
  expect(row?.source).toBe("Default");
});
