import {
  compileResolvedKeybindingsConfig,
  DEFAULT_RESOLVED_KEYBINDINGS,
} from "@t3tools/shared/keybindings";
import { expect, it } from "vite-plus/test";

import { resolveShortcutCommand } from "../../keybindings";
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

it("keeps a key the user bound to something else", () => {
  const config = withRailKeybindings([
    ...DEFAULT_RESOLVED_KEYBINDINGS,
    ...compileResolvedKeybindingsConfig([{ key: "mod+shift+d", command: "thread.pin" }]),
  ]);
  expect(resolveShortcutCommand(press("d", { metaKey: true }), config, options)).toBe("thread.pin");
});
