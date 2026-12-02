import { test, expect, finishOnboarding } from './fixtures';
import AxeBuilder from '@axe-core/playwright';

test.describe('Accessibility', () => {
  test('should not have any automatically detectable accessibility issues', async ({ page }) => {
    await page.goto('/');

    // Wait for the app to be fully loaded
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    expect(accessibilityScanResults.violations).toEqual([]);
  });

  test('calculator and compare views have no detectable issues', async ({ page }) => {
    // Five full axe scans; on a busy machine that outruns the default 30s
    test.slow();
    await page.goto('/');
    await finishOnboarding(page);

    // Open every collapsible section in turn so its controls are scanned too
    const scan = async () => {
      // Entrance animations fade text in; axe would read that as low contrast
      await page.waitForTimeout(600);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    };

    await scan();
    // The tax panel is gone; its bracket detail now opens inside the pay stub
    for (const section of [/Work schedule/i, /^Show brackets$/i, /Extras/i]) {
      await page.getByRole('button', { name: section }).first().click();
      await scan();
    }

    await page.getByRole('button', { name: 'Compare', exact: true }).click();
    await expect(page.getByText(/Comparing 2 scenarios/i)).toBeVisible();
    await scan();
  });

  test('calculator inputs have proper labels', async ({ page }) => {
    await page.goto('/');
    await finishOnboarding(page);
    await page.getByRole('button', { name: /Work schedule/i }).click();
    await expect(page.getByLabel('Hours/day')).toBeVisible();

    // All inputs should have associated labels
    const inputs = page.locator('input');
    const count = await inputs.count();

    for (let i = 0; i < count; i++) {
      const input = inputs.nth(i);
      const id = await input.getAttribute('id');
      const ariaLabel = await input.getAttribute('aria-label');
      const ariaLabelledBy = await input.getAttribute('aria-labelledby');

      // Each input should have either a label, aria-label, or aria-labelledby
      const hasLabel = id ? await page.locator(`label[for="${id}"]`).count() > 0 : false;
      const hasAriaLabel = !!ariaLabel;
      const hasAriaLabelledBy = !!ariaLabelledBy;

      expect(hasLabel || hasAriaLabel || hasAriaLabelledBy).toBe(true);
    }
  });

  test('focus is visible on interactive elements', async ({ page }) => {
    await page.goto('/');

    // Tab through the page and verify focus is visible
    await page.keyboard.press('Tab');

    const focusedElement = page.locator(':focus');
    await expect(focusedElement).toBeVisible();
  });
});
