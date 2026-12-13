/*
  Design-review screenshots: every main view at desktop and phone widths, in
  light and dark. Headless only. the Cloudflare beacon is blocked and Frankfurter is mocked,
  so a run neither reports a visit nor depends on the network.

  Usage: bun run tools/shots.ts <outDir> <label> [url]
*/
import { chromium, type BrowserContext, type Page } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_STATE } from "../src/types";

const [outDir, label = "shot", url = "http://localhost:5173/"] =
  process.argv.slice(2);
if (!outDir) {
  console.error("usage: bun run tools/shots.ts <outDir> <label> [url]");
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
];

const base = {
  ...DEFAULT_STATE,
  country: "US",
  region: "CA",
  currency: "USD",
  holidaysPerYear: 12,
};
const SCENARIOS = [
  {
    id: "shot-1",
    name: "$85/hr in California",
    state: { ...base, hourlyRate: 85 },
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "shot-2",
    name: "Acme offer",
    nameIsCustom: true,
    state: {
      ...base,
      employmentType: "employee-salary",
      calculationMode: "salaryToHourly",
      isSelfEmployed: false,
      targetSalary: 165000,
      annualBonus: 15000,
      equityAnnualValue: 20000,
    },
    createdAt: 1,
    updatedAt: 1,
  },
];

async function context(
  browser: Awaited<ReturnType<typeof chromium.launch>>,
  vp: (typeof VIEWPORTS)[number],
  opts: { seeded: boolean; dark: boolean },
): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 2,
    locale: "en-US",
    timezoneId: "America/Los_Angeles",
    colorScheme: opts.dark ? "dark" : "light",
  });
  await ctx.route(/cloudflareinsights\.com/, (route) => route.abort());
  await ctx.route(/api\.frankfurter\.dev/, (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ base: "USD", rates: { CAD: 1.4, EUR: 0.9 } }),
    }),
  );
  await ctx.addInitScript(
    ({ seeded, dark, scenarios }) => {
      localStorage.setItem("celery-theme", dark ? "dark" : "light");
      if (seeded) {
        localStorage.setItem("celery-location-confirmed", "true");
        if (!localStorage.getItem("celery-scenarios")) {
          localStorage.setItem("celery-scenarios", JSON.stringify(scenarios));
        }
      }
    },
    { ...opts, scenarios: SCENARIOS },
  );
  return ctx;
}

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
}

const browser = await chromium.launch({ headless: true });

for (const vp of VIEWPORTS) {
  for (const dark of [false, true]) {
    const mode = dark ? "dark" : "light";
    const file = (view: string) =>
      join(outDir, `${label}-${vp.name}-${mode}-${view}.png`);

    // Onboarding
    {
      const ctx = await context(browser, vp, { seeded: false, dark });
      const page = await ctx.newPage();
      await page.goto(url);
      await settle(page);
      await page.screenshot({ path: file("onboarding") });
      // The other branch of the sentence (the new UI only)
      const country = page.getByLabel("Select country");
      if (!dark && (await country.count()) > 0) {
        await country.click();
        const other = page.getByRole("option", { name: "another country" });
        if ((await other.count()) > 0) {
          await other.click();
          await settle(page);
          await page.screenshot({ path: file("onboarding-other") });
        } else {
          await page.keyboard.press("Escape");
        }
      }
      await ctx.close();
    }

    // Calculator, footer, Compare
    {
      const ctx = await context(browser, vp, { seeded: true, dark });
      const page = await ctx.newPage();
      await page.goto(url);
      await settle(page);
      await page.screenshot({ path: file("calculator") });
      await page.screenshot({ path: file("calculator-full"), fullPage: true });
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      await page.waitForTimeout(300);
      await page.screenshot({ path: file("footer") });
      await page.evaluate(() => window.scrollTo(0, 0));

      // The copied pay stub, saved through the download fallback
      const download = page.getByRole("button", { name: "Download PNG" });
      if (!dark && (await download.count()) > 0) {
        const [file] = await Promise.all([
          page.waitForEvent("download"),
          download.click(),
        ]);
        await file.saveAs(join(outDir, `${label}-${vp.name}-stub-image.png`));
      }

      // A salaried scenario with extras, and its bracket detail
      await page.locator("nav [title]").nth(1).click();
      const brackets = page.getByRole("button", { name: "Show brackets" });
      if ((await brackets.count()) > 0) await brackets.click();
      await settle(page);
      await page.screenshot({ path: file("extras-full"), fullPage: true });

      await page.getByRole("button", { name: "Compare", exact: true }).click();
      await settle(page);
      await page.screenshot({ path: file("compare") });
      await ctx.close();
    }
    console.log(`${vp.name} ${mode} done`);
  }
}

await browser.close();
