#!/usr/bin/env node
/**
 * Regenerates the docs screenshots that need no wallet into public/screenshots/.
 * The pool-*, earn-*, maker-* and wallet-* images need a connected test wallet and are taken separately.
 *
 *   pnpm screenshots                         # against http://127.0.0.1:3099
 *   BASE_URL=https://app.tokenonair.com pnpm screenshots
 *   SHOWN_ORIGIN=https://example.com pnpm screenshots   # address shown in invite links
 *   pnpm screenshots home market             # only shots whose group matches
 *
 * The script never confirms a market trade, so it does not move live prices.
 * Balances in the app are simulated and stored in the browser profile, which
 * is thrown away after each run.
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
const SHOWN_ORIGIN = (process.env.SHOWN_ORIGIN || "https://app.tokenonair.com").replace(/\/$/, "");
const MARKET_ID = process.env.MARKET_ID || "usd-ngn-q1-2027";
const OUT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "screenshots");
const only = process.argv.slice(2);

const PROFILES = {
  android: { ...devices["Pixel 7"], deviceScaleFactor: 2 },
  iphone: { ...devices["iPhone 14"], deviceScaleFactor: 2 },
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};

/** A wallet address that is valid on TRON, used to show automatic network matching. */
const SAMPLE_TRON_ADDRESS = "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE";

await mkdir(OUT_DIR, { recursive: true });
const browser = await chromium.launch();
const results = [];

async function session(group, device, theme, run) {
  if (only.length > 0 && !only.some((o) => group.includes(o))) return;
  const context = await browser.newContext({
    ...PROFILES[device],
    colorScheme: theme,
    locale: "en-NG",
    serviceWorkers: "block",
  });
  if (SHOWN_ORIGIN !== BASE_URL) {
    await context.route(`${SHOWN_ORIGIN}/**`, async (route) => {
      const request = route.request();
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

/** Opens the mobile buy sheet on the market page and types an amount. */
async function openBuySheet(page, amount = "5000") {
  await page.getByRole("button", { name: /^Buy Yes/ }).first().click();
  await page.waitForTimeout(600);
  await page.getByRole("dialog").locator(`#amt-${MARKET_ID}`).fill(amount);
  await page.waitForTimeout(400);
}

async function openDeposit(page, tab) {
  await page.getByRole("button", { name: /deposit/i }).first().click();
  await page.waitForTimeout(600);
  await page.getByRole("radio", { name: /^USDT/ }).click();
  if (tab === "withdraw") {
    await page.getByRole("tab", { name: /withdraw/i }).first().click();
    await page.waitForTimeout(400);
  }
}

// ------------------------------------------------------------ Android, light
await session("home market trade", "android", "light", async ({ page, go, shot, step }) => {
  await step("home", async () => {
    await go("/");
    await shot("home");
  });

  await step("market-order-book", async () => {
    await go(`/market/${MARKET_ID}`);
    await page.getByRole("region", { name: "Order book and recent trades" }).scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 120));
    await page.waitForTimeout(400);
    await shot("market-order-book");
  });

  await step("buy-sheet", async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await openBuySheet(page);
    await shot("buy-sheet");
  });

  await step("buy-review", async () => {
    await page.getByRole("dialog").getByRole("button", { name: /^Buy Yes$/ }).click();
    await page.waitForTimeout(500);
    await shot("buy-review");
  });

  await step("limit-order", async () => {
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name: "Edit" }).click();
    await sheet.getByRole("radio", { name: "Limit" }).click();
    await page.waitForTimeout(300);
    // Ten cents under the market so the order rests instead of filling.
    for (let i = 0; i < 10; i++) await sheet.getByRole("button", { name: "Decrease limit price" }).click();
    await page.waitForTimeout(300);
    await shot("limit-order");
  });

  await step("limit-placed", async () => {
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name: "Review limit buy" }).click();
    await page.waitForTimeout(400);
    await sheet.getByRole("button", { name: /^Place limit buy/ }).click();
    await page.waitForTimeout(700);
    await shot("limit-placed");
  });

  await step("portfolio", async () => {
    await go("/portfolio");
    await shot("portfolio");
  });

  await step("portfolio-open-orders", async () => {
    await page.getByRole("tab", { name: /Open limit orders/ }).click();
    await page.waitForTimeout(400);
    await page.getByRole("tablist", { name: "Portfolio tabs" }).scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -80));
    await page.waitForTimeout(300);
    await shot("portfolio-open-orders");
  });
});

await session("deposit withdraw", "android", "light", async ({ page, go, shot, step }) => {
  await step("deposit", async () => {
    await go("/portfolio");
    await openDeposit(page, "deposit");
    await shot("deposit");
  });

  await step("deposit-done", async () => {
    await page.getByRole("button", { name: "Add demo USDT" }).click();
    await page.waitForTimeout(500);
    await shot("deposit-done");
  });

  await step("withdraw", async () => {
    await go("/portfolio");
    await openDeposit(page, "withdraw");
    await shot("withdraw-amount");

    await page.locator("#wd-usdt").fill("20");
    await page.locator("#wd-addr").fill(SAMPLE_TRON_ADDRESS);
    await page.waitForTimeout(500);
    await shot("withdraw-address");

    await page.getByRole("button", { name: "Continue" }).click();
    await page.waitForTimeout(500);
    await shot("withdraw-review");

    await page.getByRole("button", { name: /^Send / }).click();
    await page.waitForTimeout(600);
    await shot("withdraw-done");
  });
});

await session("rewards share", "android", "light", async ({ page, go, shot, step }) => {
  await step("share-card", async () => {
    await go("/portfolio");
    await page.getByRole("button", { name: /share P&L/i }).first().click();
    await page.waitForTimeout(1200);
    await shot("share-post");
    await page.getByRole("radio", { name: "Story" }).click();
    await page.waitForTimeout(700);
    await shot("share-story");
  });

  await step("naira", async () => {
    await go("/portfolio");
    await openDeposit(page, "deposit");
    await page.getByRole("radio", { name: /^Naira/ }).click();
    await page.waitForTimeout(400);
    await shot("deposit-naira");
  });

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
    await add.nth(3).click();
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
  await step("portfolio-dark", async () => {
    await go("/portfolio");
    await shot("portfolio-dark");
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
