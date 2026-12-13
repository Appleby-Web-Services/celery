import { test as base, expect, type Page } from "@playwright/test";

export const FRANKFURTER = /api\.frankfurter\.dev/;

/*
  Every test runs with the Cloudflare beacon blocked and exchange rates mocked, so a run
  never reports a visit and never depends on the network. A test that needs
  different rates, or none, registers its own route: page routes win over
  these context routes.
*/
export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.route(/cloudflareinsights\.com/, (route) => route.abort());
    await context.route(FRANKFURTER, (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ base: "USD", rates: { CAD: 1.4, EUR: 0.9 } }),
      }),
    );
    await provide(context);
  },
});

export { expect, type Page };

/** Leaves the first-visit screen with whatever location it shows. */
export async function finishOnboarding(page: Page) {
  await page.getByRole("button", { name: "Show my take-home" }).click();
  await expect(page.getByLabel("Hourly rate")).toBeVisible();
}
