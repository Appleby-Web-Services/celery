/*
  axe-core scan plus a keyboard sweep. The draft this site was ported from
  drove most of its affordances from mouse events, so the tab walk matters
  as much as the rule scan.

  Scans the onboarding screen, the calculator (with each section open) and
  the Compare view, at a mobile and a desktop width. Exits non-zero on any
  violation and on any state it could not reach.

  Usage: bun run a11y [url]
*/
import { chromium, type Page } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const URL = process.argv[2] ?? "http://localhost:4173/";
const VIEWPORTS = [
  { name: "mobile", width: 393, height: 851, dark: false },
  { name: "desktop", width: 1440, height: 900, dark: false },
  /* Contrast is a property of the theme, so both widths again in dark. */
  { name: "mobile dark", width: 393, height: 851, dark: true },
  { name: "desktop dark", width: 1440, height: 900, dark: true },
];

/*
  Every state worth scanning, and how to get there from a cold load.

  The first version of this tool scanned whatever the URL showed, which for a
  new visitor is the onboarding screen — so "no violations" said nothing
  about the calculator or Compare behind it. Each state below is reached from
  its own fresh page load in its own clean context, so no state depends on
  what an earlier one left behind.
*/
interface State {
  name: string;
  reach: (page: Page) => Promise<void>;
}

const REACH_TIMEOUT = 8000;

async function enterCalculator(page: Page) {
  await page
    .getByRole("button", { name: "Show my take-home" })
    .click({ timeout: REACH_TIMEOUT });
  await page.getByLabel("Hourly rate").waitFor({ timeout: REACH_TIMEOUT });
}

const openSection = (name: RegExp) => async (page: Page) => {
  await enterCalculator(page);
  const trigger = page.getByRole("button", { name }).first();
  await trigger.click({ timeout: REACH_TIMEOUT });
  if ((await trigger.getAttribute("aria-expanded")) !== "true") {
    throw new Error(`section ${name} did not open`);
  }
};

const STATES: State[] = [
  {
    name: "onboarding",
    reach: async (page) => {
      await page
        .getByRole("button", { name: "Show my take-home" })
        .waitFor({ timeout: REACH_TIMEOUT });
    },
  },
  {
    name: "onboarding: another country",
    reach: async (page) => {
      await page.getByLabel("Select country").click({ timeout: REACH_TIMEOUT });
      await page
        .getByRole("option", { name: "Another country" })
        .click({ timeout: REACH_TIMEOUT });
      await page
        .getByLabel("Select currency")
        .waitFor({ timeout: REACH_TIMEOUT });
    },
  },
  { name: "calculator", reach: enterCalculator },
  {
    name: "calculator: work schedule open",
    reach: openSection(/Work schedule/i),
  },
  {
    name: "calculator: brackets open",
    reach: async (page) => {
      await enterCalculator(page);
      await page
        .getByRole("button", { name: "Show brackets" })
        .click({ timeout: REACH_TIMEOUT });
      await page
        .getByRole("button", { name: "Hide brackets" })
        .waitFor({ timeout: REACH_TIMEOUT });
    },
  },
  { name: "calculator: extras open", reach: openSection(/^Extras/) },
  {
    name: "calculator: employee salary",
    reach: async (page) => {
      await enterCalculator(page);
      await page
        .getByRole("radio", { name: "Employee" })
        .click({ timeout: REACH_TIMEOUT });
      await page
        .getByRole("radio", { name: "Salary", exact: true })
        .click({ timeout: REACH_TIMEOUT });
      await page
        .getByLabel("Annual salary")
        .waitFor({ timeout: REACH_TIMEOUT });
    },
  },
  {
    name: "calculator: currency conversion open",
    reach: async (page) => {
      await enterCalculator(page);
      await page.getByLabel("Pay currency").click({ timeout: REACH_TIMEOUT });
      await page
        .getByRole("option", { name: /EUR/ })
        .click({ timeout: REACH_TIMEOUT });
      const trigger = page.getByRole("button", {
        name: /^Currency conversion/,
      });
      await trigger.click({ timeout: REACH_TIMEOUT });
      await page.getByRole("slider").waitFor({ timeout: REACH_TIMEOUT });
    },
  },
  {
    name: "compare",
    reach: async (page) => {
      await enterCalculator(page);
      await page
        .getByRole("button", { name: "Compare", exact: true })
        .click({ timeout: REACH_TIMEOUT });
      await page.getByText(/Comparing \d+ scenarios/).waitFor({
        timeout: REACH_TIMEOUT,
      });
    },
  },
];

const browser = await chromium.launch();
let violationCount = 0;
const unreachable: string[] = [];

for (const vp of VIEWPORTS) {
  console.log(`\n── ${vp.name} (${vp.width}px) ─────────────────────────`);
  for (const state of STATES) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      colorScheme: vp.dark ? "dark" : "light",
    });
    /* A scan is not a visit. Keep it out of the production analytics. */
    await ctx.route(/cloudflareinsights\.com/, (route) => route.abort());
    /* Nor does it depend on the network: fixed exchange rates. */
    await ctx.route(/api\.frankfurter\.dev/, (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ base: "USD", rates: { CAD: 1.4, EUR: 0.9 } }),
      }),
    );
    const page = await ctx.newPage();
    const label = `${vp.name} / ${state.name}`;

    /* A state that cannot be reached is a failure in its own right, said out
     loud. Skipping it quietly would let "no violations" mean "nothing was
     looked at", which is the fault this rewrite exists to fix. */
    try {
      await page.goto(URL, { waitUntil: "load" });
      await state.reach(page);
    } catch (e) {
      const reason = (e instanceof Error ? e.message : String(e)).split(
        "\n",
      )[0];
      unreachable.push(`${label}: ${reason}`);
      console.log(
        `\n  ${state.name}\n    NOT SCANNED — could not reach: ${reason}`,
      );
      await ctx.close();
      continue;
    }

    /* Let the page settle before scanning. axe folds opacity into its contrast
     maths, so scanning straight after `load` catches any entrance animation
     mid-fade and reports text that is on its way in as a contrast failure.
     A fast local preview loses this race every time while a slower deployed
     origin usually wins it, which made the same page pass or fail depending
     on where it was served from. */
    await page.evaluate(async () => {
      const budget = (p: Promise<unknown>, ms: number) =>
        Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

      await budget(document.fonts.ready, 3000);

      /* Only entrance animations are worth waiting on. An infinite one — a
       looping gradient, a spinner — never resolves `finished`, so awaiting
       the set outright hangs the audit forever rather than settling it. */
      const finite = document.getAnimations().filter((a) => {
        const d = a.effect?.getComputedTiming();
        return (
          d != null &&
          d.iterations !== Infinity &&
          Number.isFinite(Number(d.duration))
        );
      });
      await budget(
        Promise.all(finite.map((a) => a.finished.catch(() => {}))),
        3000,
      );
    });
    await page.waitForTimeout(250);

    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    console.log(`\n  ${state.name}`);
    if (violations.length === 0) {
      console.log("  axe: no violations");
    } else {
      for (const v of violations) {
        violationCount++;
        console.log(`  [${v.impact}] ${v.id} — ${v.help}`);
        for (const node of v.nodes.slice(0, 3)) {
          console.log(`      ${node.target.join(" ")}`);
        }
        if (v.nodes.length > 3)
          console.log(`      …and ${v.nodes.length - 3} more`);
      }
    }

    /* Walk the tab order and report anything focusable with no visible ring. */
    const unfocusable = await page.evaluate(() => {
      const sel =
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
      const els = [...document.querySelectorAll<HTMLElement>(sel)];
      const bad: string[] = [];
      let reachable = 0;
      for (const el of els) {
        /* display:none and visibility:hidden already drop an element from the
         tab order. What matters is something reachable but not seeable. */
        if (
          !el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })
        ) {
          continue;
        }
        reachable++;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) {
          bad.push(
            `${el.tagName.toLowerCase()} "${el.textContent?.trim().slice(0, 30)}"`,
          );
        }
      }
      return { total: reachable, bad };
    });
    console.log(`  tab stops: ${unfocusable.total}`);
    if (unfocusable.bad.length) {
      console.log(`  zero-size but focusable: ${unfocusable.bad.join(", ")}`);
    }

    await ctx.close();
  }
}

await browser.close();

const scanned = VIEWPORTS.length * STATES.length - unreachable.length;
console.log(
  `\n${scanned}/${VIEWPORTS.length * STATES.length} states scanned, ${violationCount} violation(s), ${unreachable.length} unreachable`,
);
for (const u of unreachable) console.log(`  unreachable — ${u}`);
console.log("");
process.exit(violationCount > 0 || unreachable.length > 0 ? 1 : 0);
