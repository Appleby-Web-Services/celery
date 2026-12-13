/*
  Holds the build to its privacy statement: "your figures stay in your
  browser".

  Drives the production build the way a visitor would, clicking every element
  that shows a figure or a scenario name, and reads every request the page
  makes to any other site. Nothing third-party is delivered: each request is
  answered here. The audit fails if a request goes anywhere but the two
  services the privacy section names (Cloudflare Web Analytics and the
  Frankfurter exchange-rate API), or if any request carries a rate, a salary,
  a result or a scenario name.

  The browser is launched without the automation flag and with an ordinary
  user agent, so scripts that skip automated browsers (the Cloudflare beacon
  does) run as they would for a visitor.

  Usage: bun run tools/audit-requests.ts [url]
*/
import { chromium, type Request } from "playwright";
import { gunzipSync } from "node:zlib";
import { DEFAULT_STATE } from "../src/types";

const args = process.argv.slice(2);
const URL_ = args.find((a) => !a.startsWith("--")) ?? "http://localhost:4173/";
const ORIGIN = new URL(URL_).origin;

/* The only other sites the page may talk to, as the privacy section says. */
const ALLOWED_HOSTS = [
  /(^|\.)cloudflareinsights\.com$/,
  /^api\.frankfurter\.dev$/,
];

/* Distinctive values, so a leak is unmistakable in a payload. */
const RATE = 123;
const SALARY = 187_654;
const SCENARIO_NAME = "ZEBRA-OFFER-7731";

const base = {
  ...DEFAULT_STATE,
  country: "US",
  region: "CA",
  currency: "USD",
  holidaysPerYear: 12,
};
const SCENARIOS = [
  {
    id: "audit-1",
    name: `$${RATE}/hr in California`,
    state: { ...base, hourlyRate: RATE },
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "audit-2",
    name: SCENARIO_NAME,
    nameIsCustom: true,
    state: {
      ...base,
      employmentType: "employee-salary",
      calculationMode: "salaryToHourly",
      isSelfEmployed: false,
      targetSalary: SALARY,
      annualBonus: 23_456,
    },
    createdAt: 1,
    updatedAt: 1,
  },
];

interface Captured {
  url: string;
  body: string;
}

function decode(request: Request): string {
  const buffer = request.postDataBuffer();
  if (!buffer) return "";
  const text = buffer.toString("utf8");
  try {
    return gunzipSync(buffer).toString("utf8");
  } catch {
    return text;
  }
}

const browser = await chromium.launch({
  headless: true,
  channel: "chromium",
  args: ["--disable-blink-features=AutomationControlled"],
});
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
});
await ctx.addInitScript(() => {
  Object.defineProperty(Navigator.prototype, "webdriver", {
    get: () => false,
  });
});

const captured: Captured[] = [];
const blocked: string[] = [];
await ctx.route(
  (url) => url.origin !== ORIGIN,
  async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    captured.push({ url: request.url(), body: decode(request) });
    if (!ALLOWED_HOSTS.some((h) => h.test(url.hostname))) {
      blocked.push(request.url());
      await route.abort();
      return;
    }
    // Answered locally: an audit is not a visit
    if (url.hostname === "api.frankfurter.dev") {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ base: "USD", rates: { CAD: 1.4, EUR: 0.9 } }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: url.pathname.endsWith(".js")
        ? "application/javascript"
        : "application/json",
      body: url.pathname.endsWith(".js") ? "" : "{}",
    });
  },
);
await ctx.addInitScript((scenarios) => {
  localStorage.setItem("celery-location-confirmed", "true");
  if (!localStorage.getItem("celery-scenarios")) {
    localStorage.setItem("celery-scenarios", JSON.stringify(scenarios));
  }
}, SCENARIOS);

const page = await ctx.newPage();
await page.goto(URL_, { waitUntil: "load" });
await page.getByLabel("Hourly rate").waitFor();
// Let late scripts load, as they would for a visitor
await page.waitForTimeout(3000);

/* Click everything that shows a figure or a name. */
const tabs = page.locator("nav [title]");
await tabs.nth(1).click();
await tabs.nth(0).click();
await tabs.nth(0).dblclick();
await page.keyboard.press("Escape");
await page.getByLabel("Hourly rate").click();
await page.getByLabel("Hourly rate").fill(String(RATE + 1));
await page.getByLabel("Hourly rate").fill(String(RATE));
await page.getByRole("button", { name: /Work schedule/ }).click();
await page.getByRole("button", { name: /^Extras/ }).click();
const stub = page.getByLabel("Pay stub");
await stub.getByText("Gross pay").click();
await stub.getByText("Federal income tax").click();
await page.getByTestId("result-net").click();
await stub.getByRole("button", { name: "Show brackets" }).click();
await stub.getByText("Monthly").click();
await page.getByRole("radio", { name: "Employee" }).click();
await page.getByRole("radio", { name: "Contractor" }).click();
await tabs.nth(1).click();
await page.getByTestId("result-net").click();
await page.getByRole("button", { name: "Compare", exact: true }).click();
await page.getByTestId("compare-verdict").click();
for (const cell of await page.locator("td[data-value]").all()) {
  await cell.click();
}
await page.getByRole("columnheader").nth(1).click();
await page.getByRole("heading", { name: "Privacy" }).click();

/* Every figure on screen, in both views, is something that must not leave. */
const figures = new Set<string>();
const collect = async () => {
  const found = await page.evaluate(() =>
    [...document.body.innerText.matchAll(/[$€][\d,]{3,}/g)].map((m) => m[0]),
  );
  for (const f of found) figures.add(f);
};
await collect();
await tabs.nth(0).click();
await collect();

// Let anything queued go, then force an unload flush
await page.waitForTimeout(4000);
await page.evaluate(() => {
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("pagehide"));
});
await page.waitForTimeout(1500);
await browser.close();

// ── Verdict ────────────────────────────────────────────────────────────

const hosts = [...new Set(captured.map((c) => new URL(c.url).hostname))];
console.log(`\n  ${URL_}`);
console.log(
  `  ${captured.length} request(s) to other sites${hosts.length ? `: ${hosts.join(", ")}` : ""}`,
);

const sentinels = [
  String(RATE),
  `${RATE}/hr`,
  SALARY.toLocaleString("en-US"),
  String(SALARY),
  SCENARIO_NAME,
  "California",
  ...figures,
];
const problems: string[] = [];
for (const { url, body } of captured) {
  const haystack = `${decodeURIComponent(url)}\n${body}`;
  for (const s of sentinels) {
    /* A bare number has to stand alone to count: "123" inside a timestamp
       or a version string is not the rate. */
    const pattern = /^\d+$/.test(s)
      ? new RegExp(`(?<![\\d.])${s}(?![\\d.])`)
      : new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const hit = pattern.exec(haystack);
    if (hit) {
      const at = Math.max(0, hit.index - 60);
      problems.push(
        `"${s}" sent to ${new URL(url).hostname}: …${haystack.slice(at, hit.index + s.length + 40)}…`,
      );
    }
  }
}
for (const url of blocked) {
  problems.push(`request to a site the privacy section does not name: ${url.slice(0, 120)}`);
}

console.log(
  `  checked for ${sentinels.length} values: the rate, the salary, the scenario name, the region and ${figures.size} on-screen figures`,
);

if (problems.length > 0) {
  console.log(`\n  FAIL: ${problems.length} problem(s)`);
  for (const p of [...new Set(problems)].slice(0, 20)) console.log(`    ${p}`);
  console.log("");
  process.exit(1);
}
console.log(
  "  PASS: no request went to an unnamed site, and no figure or scenario name left the browser\n",
);
