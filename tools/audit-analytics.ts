/*
  Holds the build to its privacy statement: "your figures stay in your
  browser".

  Drives the production build the way a visitor would, clicking every element
  that shows a figure or a scenario name, and reads every request the page
  tries to send to PostHog. Nothing is delivered: each request is answered
  here. The audit fails if any payload contains a rate, a salary, a result or
  a scenario name, or carries clicked text or element attributes at all.

  PostHog ignores automated browsers, so the browser is launched without the
  automation flag and with an ordinary user agent; otherwise there would be
  nothing to read and the audit would pass for the wrong reason. A build with
  no PostHog key sends nothing either: that is reported as "not checked", and
  fails under --require-events.

  Usage: bun run tools/audit-analytics.ts [url] [--require-events]
*/
import { chromium, type Request } from "playwright";
import { gunzipSync } from "node:zlib";
import { DEFAULT_STATE } from "../src/types";

const args = process.argv.slice(2);
const requireEvents = args.includes("--require-events");
const URL_ = args.find((a) => !a.startsWith("--")) ?? "http://localhost:4173/";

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
  if (/compression=gzip/.test(request.url())) {
    try {
      return gunzipSync(buffer).toString("utf8");
    } catch {
      /* fall through to the raw text */
    }
  }
  const text = buffer.toString("utf8");
  // Form-encoded base64, PostHog's older transport
  const match = /^data=([^&]+)/.exec(text);
  if (match?.[1]) {
    try {
      return Buffer.from(decodeURIComponent(match[1]), "base64").toString(
        "utf8",
      );
    } catch {
      return text;
    }
  }
  return text;
}

/* The full Chromium build in headless mode, not the headless shell: the
   shell announces "HeadlessChrome" in its client hints, which PostHog reads
   as a bot. */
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
  const brands = [
    { brand: "Chromium", version: "131" },
    { brand: "Google Chrome", version: "131" },
  ];
  Object.defineProperty(Navigator.prototype, "userAgentData", {
    get: () => ({ brands, mobile: false, platform: "macOS" }),
  });
});

const captured: Captured[] = [];
await ctx.route(/posthog\.com/, async (route) => {
  const request = route.request();
  captured.push({ url: request.url(), body: decode(request) });
  // Answered locally: an audit is not a visit
  await route.fulfill({
    status: 200,
    contentType: request.url().endsWith(".js")
      ? "application/javascript"
      : "application/json",
    body: request.url().endsWith(".js") ? "" : "{}",
  });
});
await ctx.route(/api\.frankfurter\.dev/, (route) =>
  route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ base: "USD", rates: { CAD: 1.4, EUR: 0.9 } }),
  }),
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
// PostHog loads when the page goes idle
await page.waitForTimeout(6000);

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

// Let the batch go, then force the unload flush
await page.waitForTimeout(4000);
await page.evaluate(() => {
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("pagehide"));
});
await page.waitForTimeout(1500);
await browser.close();

// ── Verdict ────────────────────────────────────────────────────────────

const events = captured.filter((c) => c.body.includes('"event"'));
const names = events.flatMap((c) =>
  [...c.body.matchAll(/"event":"([^"]+)"/g)].map((m) => m[1] ?? ""),
);
const count = (name: string) => names.filter((n) => n === name).length;

console.log(`\n  ${URL_}`);
if (args.includes("--verbose")) {
  for (const c of captured) {
    console.log(`  > ${c.url.slice(0, 110)}\n    ${c.body.slice(0, 600)}`);
  }
}
console.log(
  `  ${captured.length} request(s) to PostHog intercepted, ${names.length} event(s)`,
);
const tally = [...new Set(names)].map((n) => `${n} x${count(n)}`).join(", ");
if (tally) console.log(`  events: ${tally}`);

if (names.length === 0) {
  console.log(
    "\n  NOT CHECKED: this build sent no analytics events (no PostHog key?).\n",
  );
  process.exit(requireEvents ? 1 : 0);
}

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
        `"${s}" in a payload: …${haystack.slice(at, hit.index + s.length + 40)}…`,
      );
    }
  }
  for (const key of ["$el_text", "attr__", "nth_child_text"]) {
    if (body.includes(key)) problems.push(`payload carries ${key}`);
  }
  if (/\$elements_chain":"[^"]*\btext=/.test(body)) {
    problems.push("payload carries text in $elements_chain");
  }
}

console.log(
  `  checked for ${sentinels.length} values: the rate, the salary, the scenario name, the region and ${figures.size} on-screen figures`,
);

if (count("$autocapture") === 0) {
  problems.push(
    "no $autocapture event was sent, so masking was not exercised (did ph-no-capture swallow every click?)",
  );
}

if (problems.length > 0) {
  console.log(`\n  FAIL: ${problems.length} problem(s)`);
  for (const p of [...new Set(problems)].slice(0, 20)) console.log(`    ${p}`);
  console.log("");
  process.exit(1);
}
console.log(
  "  PASS: no figure, scenario name, clicked text or element attribute left the browser\n",
);
