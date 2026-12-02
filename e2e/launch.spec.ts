import { test, expect, finishOnboarding } from "./fixtures";

/* What the pre-launch QA pass found and fixed. Each test names the defect it
   keeps from coming back. */
test.use({ locale: "en-US", timezoneId: "America/Los_Angeles" });

test.describe("scenario names follow the inputs", () => {
  test("a tab named by its hourly rate is renamed when the pay basis, currency or region changes", async ({
    page,
  }) => {
    await page.goto("/");
    await finishOnboarding(page);
    const tab = page.locator("nav [title]").first();

    await page.getByLabel("Hourly rate").fill("45");
    await expect(tab).toHaveText("$45/hr in California");

    // It used to stay "$45/hr in California" over a salary
    await page.getByRole("radio", { name: "Employee" }).click();
    await page.getByRole("radio", { name: "Salary" }).click();
    await page.getByLabel("Annual salary").fill("90000");
    await expect(tab).toHaveText("$90,000/yr in California");

    await page.getByLabel("State").click();
    await page.getByRole("option", { name: "Texas" }).click();
    await expect(tab).toHaveText("$90,000/yr in Texas");

    // Paid in euros: the name takes the euro sign, not a dollar sign
    await page.getByLabel("Pay currency").click();
    await page.getByRole("option", { name: /EUR/ }).click();
    await expect(tab).toHaveText("€90,000/yr in Texas");

    // The scenario nobody has touched keeps its placeholder name
    await expect(page.locator("nav [title]").nth(1)).toHaveText("New Job");
  });

  test("outside the US and Canada the name is the rate alone", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByLabel("Select country").click();
    await page.getByRole("option", { name: "another country" }).click();
    await page.getByLabel("Select currency").click();
    await page.getByRole("option", { name: "British pounds" }).click();
    await finishOnboarding(page);

    // It used to read "$60/hr in " with a dollar sign and nothing after "in"
    await page.getByLabel("Hourly rate").fill("60");
    await expect(page.locator("nav [title]").first()).toHaveText("£60/hr");
  });

  test("an hourly rate keeps its cents on the pay stub", async ({ page }) => {
    await page.goto("/");
    await finishOnboarding(page);
    await page.getByLabel("Hourly rate").fill("62.5");
    await expect(page.getByRole("region", { name: "Pay stub" })).toContainText(
      "$62.50/hr",
    );
  });
});

test.describe("tab strip", () => {
  test("ten tabs do not push the page wider than a laptop screen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.goto("/");
    await finishOnboarding(page);
    const add = page.getByRole("button", { name: /^Add scenario/ });
    for (let i = 0; i < 8; i++) {
      await add.click();
      await page.keyboard.press("Enter");
    }
    await expect(page.locator("nav [title]")).toHaveCount(10);

    // The strip scrolls inside itself; the page was 483px too wide before
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    // The newest tab is active and scrolled into the visible part
    await expect(page.locator("nav [title]").last()).toBeInViewport();
    await expect(page.getByLabel("Country")).toBeInViewport();
  });
});

test.describe("theme", () => {
  test("a saved dark theme is applied before the app mounts", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("celery-theme", "dark");
      document.addEventListener("DOMContentLoaded", () => {
        document.documentElement.dataset.darkAtParse = String(
          document.documentElement.classList.contains("dark"),
        );
      });
    });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute(
      "data-dark-at-parse",
      "true",
    );
    // The address bar colour follows a forced theme, not the system scheme
    await expect(
      page.locator('meta[name="theme-color"]').first(),
    ).toHaveAttribute("content", "#071009");
  });
});

test.describe("search and sharing", () => {
  test("each view has exactly one h1, and the head parses", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await finishOnboarding(page);
    await expect(page.locator("h1")).toHaveCount(1);
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await expect(page.locator("h1")).toHaveCount(1);

    const title = await page.title();
    expect(title.length).toBeLessThanOrEqual(60);
    const description = await page
      .locator('meta[name="description"]')
      .getAttribute("content");
    expect(description?.length).toBeGreaterThanOrEqual(120);
    expect(description?.length).toBeLessThanOrEqual(160);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://celery.info/",
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image",
    );

    const jsonLd = await page
      .locator('script[type="application/ld+json"]')
      .textContent();
    const graph = (
      JSON.parse(jsonLd ?? "{}") as { "@graph": { "@type": string }[] }
    )["@graph"];
    expect(graph.map((node) => node["@type"])).toEqual([
      "WebSite",
      "WebApplication",
      "Organization",
    ]);
  });

  test("the 404 page says what happened and links home", async ({ page }) => {
    await page.goto("/404.html");
    await expect(page.locator("h1")).toHaveText(
      "There is no page at this address.",
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex",
    );
    await page.getByRole("link", { name: "Open the calculator" }).click();
    await expect(
      page.getByRole("button", { name: "Show my take-home" }),
    ).toBeVisible();
  });
});
