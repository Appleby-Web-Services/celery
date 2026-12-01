import { test, expect, type Page } from "@playwright/test";

/* A US browser throughout, so "a location that differs from the locale"
   means Canada. */
test.use({ locale: "en-US", timezoneId: "America/Los_Angeles" });

const FRANKFURTER = /api\.frankfurter\.dev/;

async function mockRates(page: Page) {
  await page.route(FRANKFURTER, (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ base: "USD", rates: { CAD: 1.4, EUR: 0.9 } }),
    }),
  );
}

async function finishOnboarding(page: Page) {
  await page.getByRole("button", { name: /Calculate My Salary/i }).click();
  await expect(page.getByLabel("Hourly rate")).toBeVisible();
}

/** A headline figure of the results card, as assistive tech reads it. */
async function exactFigure(
  page: Page,
  which: "gross" | "net",
): Promise<string> {
  const value = await page
    .getByTestId(`result-${which}`)
    .locator("[data-value]")
    .last()
    .getAttribute("data-value");
  return value ?? "";
}

test.describe("location", () => {
  test("a chosen country survives a reload", async ({ page }) => {
    await page.goto("/");
    // Locale says US; the user says Canada
    await expect(page.getByLabel("Select country")).toContainText(
      "United States",
    );
    await page.getByLabel("Select country").click();
    await page.getByRole("option", { name: /Canada/ }).click();
    await page.getByLabel("Select province").click();
    await page.getByRole("option", { name: "British Columbia" }).click();
    await finishOnboarding(page);

    await page.reload();

    await expect(page.getByLabel("Country")).toContainText("Canada");
    await expect(page.getByLabel("Province")).toContainText("British Columbia");
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("celery-scenarios") ?? "[]").map(
        (s: { state: { country: string; region: string; currency: string } }) =>
          [s.state.country, s.state.region, s.state.currency].join("/"),
      ),
    );
    expect(saved).toEqual(["CA/BC/CAD", "CA/BC/CAD"]);
  });

  test("a country picked on the first screen survives a reload before confirming", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByLabel("Select country").click();
    await page.getByRole("option", { name: /Canada/ }).click();
    await page.reload();
    await expect(page.getByLabel("Select country")).toContainText("Canada");
  });

  test("a new scenario inherits the current location and currency", async ({
    page,
  }) => {
    await page.goto("/");
    await finishOnboarding(page);
    await page.getByLabel("State").click();
    await page.getByRole("option", { name: "Texas" }).click();

    await page.getByRole("button", { name: "Add scenario" }).click();
    await page.keyboard.press("Enter");

    await expect(page.getByLabel("Country")).toContainText("United States");
    await expect(page.getByLabel("State")).toContainText("Texas");
    await expect(page.getByLabel("Pay currency")).toContainText("USD");
  });
});

test.describe("tabs", () => {
  test("Current Job is the active tab after onboarding", async ({ page }) => {
    await page.goto("/");
    await finishOnboarding(page);

    const tabs = page.locator("nav [title]");
    await expect(tabs).toHaveText(["Current Job", "New Job"]);
    // Only the active tab offers its delete button without hover
    await expect(
      page.getByRole("button", { name: "Delete Current Job" }),
    ).toBeVisible();
  });

  test("renaming selects the old name, and a custom name survives rate edits", async ({
    page,
  }) => {
    await page.goto("/");
    await finishOnboarding(page);

    // Until the user names it, the tab follows the rate
    await page.getByLabel("Hourly rate").fill("60");
    await expect(page.locator("nav [title]").first()).toHaveText(
      "$60/hr in California",
    );

    await page.locator("nav [title]").first().dblclick();
    const nameInput = page.getByLabel("Scenario name");
    await expect(nameInput).toBeFocused();
    const selected = await nameInput.evaluate((el: HTMLInputElement) =>
      el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0),
    );
    expect(selected).toBe("$60/hr in California");

    // Typing replaces the selection rather than appending to it
    await page.keyboard.type("Acme offer");
    await page.keyboard.press("Enter");
    await expect(page.locator("nav [title]").first()).toHaveText("Acme offer");

    await page.getByLabel("Hourly rate").fill("85");
    await expect(page.locator("nav [title]").first()).toHaveText("Acme offer");
  });
});

test.describe("calculator", () => {
  test("Employee stays highlighted in salary mode", async ({ page }) => {
    await page.goto("/");
    await finishOnboarding(page);

    await page.getByRole("button", { name: "Employee" }).click();
    await page.getByRole("button", { name: "Salary", exact: true }).click();

    await expect(page.getByLabel("Annual salary")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Employee" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("button", { name: "Contractor" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  test("a $100,000 salary reads as exactly $100,000 gross, here and in Compare", async ({
    page,
  }) => {
    await page.goto("/");
    await finishOnboarding(page);
    await page.getByRole("button", { name: "Employee" }).click();
    await page.getByRole("button", { name: "Salary", exact: true }).click();

    await page.getByLabel("Annual salary").fill("100000");
    // No waiting for the number animation: the exact figure is there at once
    expect(await exactFigure(page, "gross")).toBe("$100,000 USD");
    // ...and the animated digits land on it too
    await expect(page.getByTestId("result-gross")).toContainText(
      "$100,000 USD/year",
    );

    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await expect(page.getByTestId("compare-gross").first()).toHaveText(
      "$100,000 USD",
    );
  });

  test("Compare shows the calculator's numbers when pay and home currency differ", async ({
    page,
  }) => {
    await mockRates(page);
    await page.goto("/");
    await page.getByLabel("Select country").click();
    await page.getByRole("option", { name: /Canada/ }).click();
    await finishOnboarding(page);

    // Paid in USD, taxed in Ontario
    await page.getByLabel("Pay currency").click();
    await page.getByRole("option", { name: /USD/ }).click();
    await page.getByLabel("Hourly rate").fill("50");

    const gross = await exactFigure(page, "gross");
    const net = await exactFigure(page, "net");
    // 50 x 2,008 billable hours = 100,400 USD = 140,560 CAD at the mocked 1.4
    expect(gross).toBe("$140,560 CAD");

    await page.getByRole("button", { name: "Compare", exact: true }).click();
    const card = page.getByTestId("compare-card").first();
    await expect(card.getByTestId("compare-gross")).toHaveText(gross);
    await expect(card.getByTestId("compare-net")).toHaveText(net);
  });

  test("says so when exchange rates are only approximate", async ({ page }) => {
    await page.route(FRANKFURTER, (route) => route.abort());
    await page.goto("/");
    await finishOnboarding(page);

    // Same currency as home: nothing is converted, so nothing to warn about
    await expect(page.getByTestId("fallback-rates-notice")).toHaveCount(0);

    await page.getByLabel("Pay currency").click();
    await page.getByRole("option", { name: /EUR/ }).click();
    await expect(page.getByTestId("fallback-rates-notice")).toContainText(
      /approximate/i,
    );
  });
});

test.describe("mobile (390px)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  const overflow = (page: Page) =>
    page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );

  test("no view is wider than the viewport, and every nav control is reachable", async ({
    page,
  }) => {
    await page.goto("/");
    expect(await overflow(page)).toBe(0);

    await finishOnboarding(page);
    expect(await overflow(page)).toBe(0);

    // The longest region name is the worst case for the location row
    await page.getByLabel("Country").click();
    await page.getByRole("option", { name: /Canada/ }).click();
    await page.getByLabel("Province").click();
    await page.getByRole("option", { name: /Newfoundland/ }).click();
    expect(await overflow(page)).toBe(0);

    // Enough tabs that the strip has to scroll inside itself
    for (let i = 0; i < 3; i++) {
      await page.getByRole("button", { name: "Add scenario" }).click();
      await page.keyboard.press("Enter");
    }
    expect(await overflow(page)).toBe(0);

    for (const control of [
      page.getByLabel("Country"),
      page.getByLabel("Province"),
      page.getByRole("button", { name: "Add scenario" }),
      page.getByRole("button", { name: "Compare", exact: true }),
      page.locator("nav [title]").first(),
    ]) {
      await control.scrollIntoViewIfNeeded();
      await expect(control).toBeInViewport();
    }

    await page.getByRole("button", { name: "Compare", exact: true }).tap();
    await expect(page.getByText(/Comparing 5 scenarios/)).toBeVisible();
    expect(await overflow(page)).toBe(0);
  });

  test("a scenario can be deleted by touch", async ({ page }) => {
    await page.goto("/");
    await finishOnboarding(page);

    // Tapping a tab selects it, which reveals its delete button
    await page.locator("nav [title]").nth(1).tap();
    const del = page.getByRole("button", { name: "Delete New Job" });
    await expect(del).toBeVisible();
    await del.tap();

    await expect(page.locator("nav [title]")).toHaveText(["Current Job"]);
  });
});
