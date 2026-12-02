import { test, expect, finishOnboarding } from "./fixtures";

/* Tax year and the "approximate" note both follow the place. A place is
   offered only the years its figures were published for. */

test.describe("tax year", () => {
  test.use({ locale: "en-CA", timezoneId: "America/Toronto" });

  test("Ontario opens on its latest year and can go back one", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText("2027 brackets, single filer.")).toBeVisible();
    await finishOnboarding(page);
    await page.getByLabel("Hourly rate").fill("60");

    const stub = page.getByLabel("Pay stub");
    const net = page.getByTestId("result-net").locator("[data-value]");
    await expect(stub.getByText("Ontario, Canada, 2027")).toBeVisible();
    const net2027 = await net.getAttribute("data-value");

    await page.getByLabel("Tax year").click();
    await page.getByRole("option", { name: "2026" }).click();
    await expect(stub.getByText("Ontario, Canada, 2026")).toBeVisible();
    await expect(page.getByText("2026 brackets, single filer.")).toBeVisible();
    await expect(net).not.toHaveAttribute("data-value", net2027 ?? "");

    // The choice is saved with the scenarios
    await page.reload();
    await expect(
      page.getByLabel("Pay stub").getByText("Ontario, Canada, 2026"),
    ).toBeVisible();
  });

  test("Quebec has one year, so it is not asked", async ({ page }) => {
    await page.goto("/");
    await finishOnboarding(page);
    await page.getByLabel("Province").click();
    await page.getByRole("option", { name: "Quebec" }).click();

    await expect(page.getByLabel("Tax year")).toHaveCount(0);
    await expect(
      page.getByLabel("Pay stub").getByText("Quebec, Canada, 2026"),
    ).toBeVisible();
  });
});

test.describe("approximate places", () => {
  test.use({ locale: "en-US", timezoneId: "America/Los_Angeles" });

  test("the stub says so for Rhode Island and not for California", async ({
    page,
  }) => {
    await page.goto("/");
    await finishOnboarding(page);
    await page.getByLabel("Hourly rate").fill("85");
    await expect(page.getByTestId("approximate-note")).toHaveCount(0);

    await page.getByLabel("State").click();
    await page.getByRole("option", { name: "Rhode Island" }).click();
    await expect(page.getByTestId("approximate-note")).toContainText(
      "Approximate. Rhode Island's 2026 brackets could not be confirmed.",
    );
  });
});
