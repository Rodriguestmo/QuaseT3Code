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
  await page.waitForSelector("[data-project-rail]", { timeout: 90_000 }).catch(() => undefined);
  await sleep(4000);
  shot("window");
  await page.screenshot({ path: join(out, "page.png") });
  const report = await page.evaluate(() => {
    const box = (selector) => {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      return rect ? { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom } : null;
    };
    return {
      url: location.href,
      title: document.title,
      rail: box("[data-project-rail]"),
      firstRailButton: box("[data-project-rail] button"),
      sidebarToggle: box('[data-sidebar="trigger"]'),
      header: box("[data-chat-header]"),
      headerContent: box("[data-chat-header] [data-thread-tab], [data-chat-header] nav, [data-chat-header] [role=listitem]"),
      buttonsInset: getComputedStyle(document.documentElement).getPropertyValue("--desktop-window-controls-inset"),
      text: document.body.innerText.slice(0, 600),
    };
  });
  console.log(JSON.stringify({ report, errors }, null, 2));
  if (!report.rail) throw new Error("The rail is not on screen");
  if (report.sidebarToggle.left < 70) throw new Error("The sidebar button is under the window buttons");
  if (report.firstRailButton.top < 36) throw new Error("A rail button is under the window buttons");
  if (report.headerContent && report.headerContent.left < report.sidebarToggle.right)
    throw new Error("The header starts under the sidebar button");
  if (errors.length > 0) throw new Error("The page threw");
} catch (error) {
  failed = true;
  console.error(error);
  shot("failure");
} finally {
  app.kill();
  await sleep(2000);
}
process.exit(failed ? 1 : 0);
