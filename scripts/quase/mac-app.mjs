// Opens the official macOS app with this build as its custom frontend and checks the title bar.
// Usage: node mac-app.mjs <app binary> <dist folder> <output folder>
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "playwright";

const [binary, dist, out] = process.argv.slice(2);
const home = realpathSync(mkdtempSync(join(tmpdir(), "quase-")));
mkdirSync(join(home, "userdata"), { recursive: true });
mkdirSync(out, { recursive: true });
writeFileSync(
  join(home, "userdata/desktop-settings.json"),
  JSON.stringify({ customFrontend: { directory: realpathSync(dist) } }),
);
// The owner's own settings that change the shell: Portuguese, and past the welcome screen.
writeFileSync(
  join(home, "userdata/client-settings.json"),
  JSON.stringify({ onboardingCompletedAt: "2026-12-14T07:12:38.945Z", language: "pt-BR", boringSidebarEnabled: true }),
);
const project = join(home, "shop");
mkdirSync(project);
execFileSync("git", ["init", "-q", project]);
const app = spawn(binary, ["--remote-debugging-port=9333", `--user-data-dir=${join(home, "chromium")}`], {
  env: { ...process.env, T3CODE_HOME: home },
  stdio: "inherit",
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shot = (name) => execFileSync("screencapture", ["-x", join(out, `${name}.png`)]);
let failed = false;
try {
  let browser;
  for (let attempt = 0; attempt < 60 && !browser; attempt += 1) {
    browser = await chromium.connectOverCDP("http://127.0.0.1:9333").catch(() => undefined);
    if (!browser) await sleep(1000);
  }
  if (!browser) throw new Error("The app opened no debugging port");
  let page;
  for (let attempt = 0; attempt < 60 && !page; attempt += 1) {
    page = browser
      .contexts()
      .flatMap((context) => context.pages())
      .find((candidate) => candidate.url().startsWith("t3code"));
    if (!page) await sleep(1000);
  }
  if (!page) throw new Error("The app opened no window");
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.waitForSelector("[data-project-rail]", { timeout: 90_000 });
  await sleep(3000);
  const osa = (script) => execFileSync("osascript", ["-e", script], { timeout: 20_000 }).toString().trim();
  // macOS asks about the local network on the first launch. It is not part of what is checked.
  try {
    osa('tell application "System Events" to tell process "UserNotificationCenter" to click button 1 of window 1');
  } catch {
    console.log("No system question to dismiss");
  }

  // One project, added by hand as the owner would.
  await page.locator("[data-project-rail] button:has(svg.lucide-plus)").click();
  await page.getByRole("option", { name: "Pasta local" }).click();
  await sleep(1500);
  const input = page.getByRole("combobox").last();
  await input.fill(project);
  await sleep(1500);
  await page.keyboard.press("Enter");
  await page.waitForSelector("[data-project-rail] [aria-current=page]", { timeout: 30_000 }).catch(() => undefined);
  await sleep(2000);

  const measure = () =>
    page.evaluate(() => {
      const box = (selector) => {
        const rect = document.querySelector(selector)?.getBoundingClientRect();
        return rect ? { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom } : null;
      };
      const toggle = document.querySelector("[data-sidebar-control] button");
      return {
        url: location.href,
        title: document.title,
        width: innerWidth,
        rail: box("[data-project-rail]"),
        firstRailButton: box("[data-project-rail] button"),
        projects: document.querySelectorAll("[data-project-rail] button[aria-label=shop]").length,
        sidebarToggle: box("[data-sidebar-control] button"),
        toggleColor: toggle ? getComputedStyle(toggle).color : null,
        sidebar: box("[data-slot=sidebar-container]"),
        headerContent: box("[data-chat-header] [role=listitem], [data-chat-header] nav"),
        rightPanelTabs: document.querySelectorAll("[data-right-panel-tab-list] [data-active-tab]").length,
        fullscreen: document.querySelector("[data-window-fullscreen]") !== null,
        text: document.body.innerText.slice(0, 500),
      };
    });
  const problems = [];
  const step = async (name, check) => {
    await sleep(1500);
    shot(name);
    await page.screenshot({ path: join(out, `${name}-page.png`) });
    const report = await measure();
    console.log(name, JSON.stringify(report, null, 2));
    for (const [text, ok] of Object.entries(check(report))) if (!ok) problems.push(`${name}: ${text}`);
  };
  const clear = (report) => ({
    "the rail is on screen": report.rail !== null,
    "the header starts after the sidebar button":
      report.headerContent !== null && report.headerContent.left >= report.sidebarToggle.right,
    "the page fits the window": report.rail.right < report.width,
  });
  const windowed = (report) => ({
    ...clear(report),
    "the sidebar button clears the window buttons": report.sidebarToggle.left >= 70,
    "the rail starts below the window buttons": report.firstRailButton.top >= 36,
  });
  await step("1-window", (report) => ({ ...windowed(report), "the project is in the rail": report.projects === 1 }));
  await page.locator("[data-sidebar-control] button").click();
  await step("2-sidebar", (report) => ({ ...windowed(report), "the sidebar sits beside the rail": report.sidebar?.left === report.rail.right }));
  await page.keyboard.press("Meta+Shift+B");
  await step("3-preview", (report) => ({ "the preview opened": report.rightPanelTabs === 1 }));
  await page.keyboard.press("Meta+W");
  await step("4-preview-closed", (report) => ({ ...windowed(report), "the preview closed, the window did not": report.rightPanelTabs === 0 }));
  const setFullscreen = (value) =>
    osa(`tell application "System Events" to tell (first process whose unix id is ${app.pid}) to set value of attribute "AXFullScreen" of window 1 to ${value}`);
  setFullscreen(true);
  await sleep(3000);
  await step("5-fullscreen", (report) => ({ ...clear(report), "the window is full screen": report.fullscreen }));
  setFullscreen(false);
  await sleep(3000);
  await step("6-window-again", windowed);
  if (errors.length > 0) problems.push(...errors);
  if (problems.length > 0) throw new Error(problems.join("\n"));
} catch (error) {
  failed = true;
  console.error(error);
  shot("failure");
} finally {
  app.kill();
  await sleep(2000);
}
process.exit(failed ? 1 : 0);
