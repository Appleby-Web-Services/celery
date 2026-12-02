import { readFileSync } from "node:fs";
import { test, expect, finishOnboarding, type Page } from "./fixtures";

test.use({ locale: "en-US", timezoneId: "America/Los_Angeles" });

const tabs = (page: Page) => page.locator("nav [title]");

const pageOverflow = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

test.describe("scenario tabs by keyboard", () => {
  test("a tab can be reached, selected and renamed without a pointer", async ({
    page,
  }) => {
    await page.goto("/");
    await finishOnboarding(page);

    // Tab reaches the second scenario's tab
    let reached = false;
    for (let i = 0; i < 20 && !reached; i++) {
      await page.keyboard.press("Tab");
      reached = await tabs(page)
        .nth(1)
        .evaluate((el) => el === document.activeElement);
    }
    expect(reached).toBe(true);

    await page.keyboard.press("Enter");
    await expect(tabs(page).nth(1)).toHaveAttribute("aria-current", "true");
    await expect(tabs(page).first()).not.toHaveAttribute("aria-current");

    await page.keyboard.press("F2");
    await expect(page.getByLabel("Scenario name")).toBeFocused();
    await page.keyboard.type("Keyboard job");
    await page.keyboard.press("Enter");

    await expect(tabs(page).nth(1)).toHaveText("Keyboard job");
    // Focus comes back to the tab rather than dropping to the page
    await expect(tabs(page).nth(1)).toBeFocused();
  });

  test("the rename button does the same for touch and screen readers", async ({
    page,
  }) => {
    await page.goto("/");
    await finishOnboarding(page);

    await page.getByRole("button", { name: "Rename Current Job" }).click();
    await page.keyboard.type("Day job");
    await page.keyboard.press("Enter");
    await expect(tabs(page).first()).toHaveText("Day job");
  });
});

test.describe("country Other", () => {
  test("a EUR scenario stays in EUR", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Select country").click();
    await page.getByRole("option", { name: "Another country" }).click();
    await page.getByLabel("Select currency").click();
    await page.getByRole("option", { name: "euros" }).click();
    await finishOnboarding(page);

    await page.getByLabel("Hourly rate").fill("60");

    // 60 x 2,080 hours (no holidays are assumed outside the US and Canada)
    const gross = page.getByTestId("result-gross").locator("[data-value]");
    await expect(gross).toHaveAttribute("data-value", "€124,800 EUR");
    await expect(
      page.getByTestId("result-net").locator("[data-value]"),
    ).toHaveAttribute("data-value", "€124,800 EUR");
    // Nothing is converted, so there is no conversion section and no CAD
    await expect(
      page.getByRole("button", { name: /Currency conversion/ }),
    ).toHaveCount(0);
    await expect(page.getByLabel("Pay stub")).not.toContainText("CAD");
    await expect(page.getByLabel("Pay stub")).toContainText(
      "No tax is taken off",
    );
  });
});

test.describe("pay stub", () => {
  test("lists each deduction and adds up to the take-home", async ({
    page,
  }) => {
    await page.goto("/");
    await finishOnboarding(page);
    await page.getByLabel("Hourly rate").fill("85");

    const stub = page.getByLabel("Pay stub");
    // The figure the share image quotes: $85/hr in California
    await expect(
      page.getByTestId("result-net").locator("[data-value]"),
    ).toHaveAttribute("data-value", "$104,765 USD");
    for (const line of [
      "Federal income tax",
      "California income tax",
      "Self-employment tax",
      "Total tax, 37.9% of pay",
    ]) {
      await expect(stub.getByText(line)).toBeVisible();
    }

    await stub.getByRole("button", { name: "Show brackets" }).click();
    await expect(
      stub.getByText("Federal brackets, after the standard deduction"),
    ).toBeVisible();
  });

  test("downloads as a PNG", async ({ page }) => {
    await page.goto("/");
    await finishOnboarding(page);

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download PNG" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("celery-pay-stub.png");
    const file = readFileSync(await download.path());
    // PNG signature, then the width from the IHDR chunk: 720px at 2x
    expect(file.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(file.readUInt32BE(16)).toBe(1440);
    expect(file.length).toBeGreaterThan(20_000);
    await expect(page.getByLabel("Pay stub").getByRole("status")).toHaveText(
      "Saved as a file",
    );
  });

  test("copies to the clipboard as an image", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    await finishOnboarding(page);

    await page.getByRole("button", { name: "Copy as image" }).click();
    await expect(page.getByLabel("Pay stub").getByRole("status")).toHaveText(
      "Copied",
    );
    const types = await page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      return items.flatMap((item) => [...item.types]);
    });
    expect(types).toContain("image/png");
  });
});

test.describe("saved note", () => {
  test("appears once, not after every edit", async ({ page }) => {
    await page.goto("/");
    await finishOnboarding(page);
    const note = page.getByText("Saved in this browser");

    await page.getByLabel("Hourly rate").fill("60");
    await expect(note).toBeVisible({ timeout: 3000 });
    await expect(note).toBeHidden({ timeout: 6000 });

    await page.getByLabel("Hourly rate").fill("61");
    // Long enough for the old behaviour (a tick a second after each edit)
    await page.waitForTimeout(2000);
    await expect(note).toBeHidden();
  });
});

test.describe("compare", () => {
  test("one table with a difference column and a verdict", async ({ page }) => {
    await page.goto("/");
    await finishOnboarding(page);
    await page.getByLabel("Hourly rate").fill("50");
    await page.getByRole("button", { name: "Compare", exact: true }).click();

    await expect(page.getByRole("table")).toHaveCount(1);
    await expect(page.getByTestId("compare-verdict")).toHaveText(
      /^\$50\/hr in California takes home \$[\d,]+ a year more than New Job\.$/,
    );

    // Second minus first, to the dollar
    const [a, b] = await page
      .getByTestId("compare-net")
      .evaluateAll((cells) =>
        cells.map((c) =>
          Number((c.getAttribute("data-value") ?? "").replace(/[^\d]/g, "")),
        ),
      );
    expect(a).toBeGreaterThan(b ?? 0);
    const diff = await page.getByTestId("compare-difference").textContent();
    const shown = Number((diff ?? "").replace(/[^\d]/g, ""));
    // Each cell is rounded on its own, so the gap can be a dollar out
    expect(Math.abs(shown - ((a ?? 0) - (b ?? 0)))).toBeLessThanOrEqual(1);
    expect(diff?.startsWith("−")).toBe(true);

    // People, not enums
    await expect(page.getByRole("table")).toContainText("Contractor, hourly");
    await expect(page.getByRole("table")).not.toContainText(
      "contractor hourly",
    );
  });

  test.describe("at 390px", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("no figure wraps and the page does not scroll sideways", async ({
      page,
    }) => {
      await page.goto("/");
      await finishOnboarding(page);
      await page.getByRole("button", { name: "Compare", exact: true }).click();
      await expect(page.getByTestId("compare-verdict")).toBeVisible();

      const wrapped = await page
        .locator("td[data-value], [data-testid=compare-difference]")
        .evaluateAll((cells) =>
          cells
            .filter((c) => {
              const range = document.createRange();
              range.selectNodeContents(c);
              // One line of text is one client rect
              return range.getClientRects().length > 1;
            })
            .map((c) => c.textContent),
        );
      expect(wrapped).toEqual([]);
      expect(await pageOverflow(page)).toBe(0);
      // With two scenarios the difference fits without scrolling the table
      await expect(page.getByTestId("compare-difference")).toBeInViewport();
    });
  });
});

test.describe("phone (390px)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("take-home stays on screen until the pay stub does", async ({
    page,
  }) => {
    await page.goto("/");
    await finishOnboarding(page);
    await page.getByLabel("Hourly rate").fill("85");

    const sticky = page.getByTestId("sticky-net");
    await expect(sticky).toBeVisible();
    await expect(sticky).toContainText("$104,765");
    await expect(sticky).toBeInViewport();

    await sticky.tap();
    await expect(page.getByTestId("result-net")).toBeInViewport();
    await expect(sticky).toBeHidden();
    expect(await pageOverflow(page)).toBe(0);
  });

  test("the privacy statement is on the page, not hidden", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByText("Your figures stay in your browser."),
    ).toBeVisible();
    await finishOnboarding(page);

    const privacy = page.getByRole("heading", { name: "Privacy" });
    await privacy.scrollIntoViewIfNeeded();
    await expect(privacy).toBeVisible();
    await expect(
      page.getByText("Anonymous usage analytics are collected.", {
        exact: true,
      }),
    ).toBeVisible();
  });
});
