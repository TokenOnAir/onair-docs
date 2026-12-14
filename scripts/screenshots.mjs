#!/usr/bin/env node
/**
 * Regenerates the docs screenshots that need no wallet into public/screenshots/.
 * The other images need a connected wallet and are taken separately.
 *
 *   pnpm screenshots                         # against http://127.0.0.1:3099
 *   BASE_URL=https://tokenonair.com pnpm screenshots
 *   SHOWN_ORIGIN=https://example.com pnpm screenshots   # address shown in invite links
 *   pnpm screenshots home market             # only shots whose group matches
 */
import { mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Reuse an already-downloaded Chromium when there is one.
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(os.homedir(), ".cache", "ms-playwright");
const { chromium, devices } = await import("playwright");

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3099").replace(/\/$/, "");
// The address shown inside the app (invite links, share cards). When it differs from
// BASE_URL, pages are opened at this address and every request is answered from BASE_URL,
// so nothing is sent to the real site.
const SHOWN_ORIGIN = (process.env.SHOWN_ORIGIN || "https://tokenonair.com").replace(/\/$/, "");
const OUT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "screenshots");
const only = process.argv.slice(2);

const PROFILES = {
  android: { ...devices["Pixel 7"], deviceScaleFactor: 2 },
  iphone: { ...devices["iPhone 14"], deviceScaleFactor: 2 },
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};

await mkdir(OUT_DIR, { recursive: true });
const browser = await chromium.launch();
const results = [];

async function session(group, device, theme, run) {
  if (only.length > 0 && !only.some((o) => group.includes(o))) return;
  const context = await browser.newContext({
    ...PROFILES[device],
    colorScheme: theme,
    locale: "en-NG",
    timezoneId: "Africa/Lagos",
    serviceWorkers: "block",
  });
  if (SHOWN_ORIGIN !== BASE_URL) {
    await context.route(`${SHOWN_ORIGIN}/**`, async (route) => {
      const request = route.request();
      // A stream never ends, so it cannot be answered this way.
      if (request.url().includes("/api/live/stream")) return route.abort();
      try {
        const response = await route.fetch({
          url: BASE_URL + request.url().slice(SHOWN_ORIGIN.length),
          headers: { ...request.headers(), "x-forwarded-host": new URL(SHOWN_ORIGIN).host },
          maxRedirects: 0,
        });
        await route.fulfill({ response });
      } catch {
        await route.abort();
      }
    });
  }
  await context.addInitScript((t) => {
    try {
      localStorage.setItem("onair_theme_v1", t);
    } catch {}
  }, theme);
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));

  const go = async (p) => {
    await page.goto(SHOWN_ORIGIN + p, { waitUntil: "networkidle" });
    await page.waitForTimeout(700);
  };
  const shot = async (name, opts = {}) => {
    await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`), ...opts });
    results.push({ name, ok: true });
    console.log(`ok    ${name}.png`);
  };
  const step = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      results.push({ name, ok: false });
      console.log(`FAIL  ${name}: ${String(e.message).split("\n")[0]}`);
    }
  };

  try {
    await run({ page, go, shot, step });
  } finally {
    if (problems.length) console.log(`      ${group}: ${problems.slice(0, 5).join(" | ")}`);
    await context.close();
  }
}

// ------------------------------------------------------------ Android, light
await session("home", "android", "light", async ({ page, go, shot, step }) => {
  await step("home", async () => {
    await go("/");
    await shot("home");
  });
});

await session("suggest booking settings", "android", "light", async ({ page, go, shot, step }) => {
  await step("suggest", async () => {
    await go("/");
    await page.getByRole("button", { name: "Suggest a market" }).click();
    await page.waitForTimeout(500);
    await shot("suggest-market");
  });

  await step("booking", async () => {
    await go("/");
    const add = page.getByRole("button", { name: /add .*slip/i });
    await add.nth(0).click();
    await add.nth(2).click();
    await page.getByRole("button", { name: /Slip/ }).last().click();
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Get code" }).click();
    await page.getByText("Your booking code").waitFor();
    await page.waitForTimeout(400);
    await shot("booking-code");
  });

  await step("settings-menu", async () => {
    await go("/");
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: /^Language/ }).click();
    await page.waitForTimeout(300);
    await shot("settings-menu");
  });
});

await session("install", "android", "light", async ({ page, go, shot, step }) => {
  await step("install-android", async () => {
    await go("/");
    await page.getByRole("button", { name: "Install", exact: true }).waitFor({ timeout: 20_000 });
    await page.waitForTimeout(400);
    await shot("install-banner-android");
    await page.getByRole("button", { name: "Install", exact: true }).click();
    await page.waitForTimeout(600);
    await shot("install-sheet-android");
  });
});

// ------------------------------------------------------------- Android, dark
await session("dark", "android", "dark", async ({ page, go, shot, step }) => {
  await step("home-dark", async () => {
    await go("/");
    await shot("home-dark");
  });
});

// -------------------------------------------------------------------- iPhone
await session("install iphone", "iphone", "light", async ({ page, go, shot, step }) => {
  await step("home-iphone", async () => {
    await go("/");
    await shot("home-iphone");
  });
  await step("install-iphone", async () => {
    await page.getByRole("button", { name: "Install", exact: true }).waitFor({ timeout: 20_000 });
    await page.waitForTimeout(400);
    await shot("install-banner-iphone");
    await page.getByRole("button", { name: "Install", exact: true }).click();
    await page.waitForTimeout(600);
    await shot("install-sheet-iphone");
  });
});

// ------------------------------------------------------------------- Desktop
await session("desktop", "desktop", "light", async ({ go, shot, step }) => {
  await step("home-desktop", async () => {
    await go("/");
    await shot("home-desktop");
  });
  await step("builders-desktop", async () => {
    await go("/builders");
    await shot("builders-desktop");
  });
});

await session("desktop embed", "desktop", "light", async ({ page, go, shot, step }) => {
  await step("embed-desktop", async () => {
    await page.setViewportSize({ width: 560, height: 420 });
    await go("/embed?builder=lagos-footy-bot");
    await shot("embed-desktop");
  });
});

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.filter((r) => r.ok).length} screenshots written to ${OUT_DIR}`);
if (failed.length) {
  console.log(`${failed.length} step(s) failed: ${failed.map((f) => f.name).join(", ")}`);
  process.exitCode = 1;
}
