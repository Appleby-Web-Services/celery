# Celery

Salary calculator. Spelled wrong on purpose.

A lightweight, offline-first salary calculator for contractors and employees in Canada and the USA. Convert an hourly rate, salary or monthly retainer to annual take-home pay, with tax estimates and total comp extras. Live at https://celery.info.

## Features

- **Hourly, Salary or Retainer**: Annual gross and net income for contractors (hourly or monthly retainer) and employees (hourly or salaried)
- **Tax Estimates**: 2026 federal + provincial/state tax brackets
- **Self-Employment Taxes**: CPP (Canada) and SE tax (US) calculations
- **Extras & Total Comp**: Bonuses, sign-on, equity, stipends, and employer match
- **Holiday Presets**: Province/state-specific statutory holidays for CA and US
- **Currency Conversion**: 20 pay currencies with live rates (Frankfurter), cached for 24 hours; when pay and home currency differ, tax is estimated on the converted amount
- **Scenarios and Compare**: Save up to 10 scenarios and compare them in one table, with a difference column and a one-line verdict
- **Pay stub**: The result reads as a pay stub you can copy or download as an image
- **Offline-First**: PWA that works without internet
- **Local Storage, No Accounts**: Your figures stay in your browser (localStorage). There is no URL or shareable state. Anonymous usage analytics are collected with PostHog, with clicked text and attributes masked

## Tech Stack

- **Vite 7** + **React 19** + **TypeScript** (strict)
- **Tailwind CSS** + **shadcn/ui** for styling
- **Vitest** for unit tests (106) and **Playwright** for end-to-end tests (50)
- **vite-plugin-pwa** for offline support
- **PostHog** for anonymous usage analytics (page views, clicks, and a few named events; it sets a cookie)

## Development

```bash
# Install dependencies
bun install

# Start dev server
bun run dev

# Unit tests (watch) / single run
bun run test
bun run test:run

# End-to-end tests (starts the dev server itself)
bun run test:e2e

# Lint and typecheck
bun run lint
bun run typecheck

# Build for production
bun run build

# Everything: typecheck, lint, unit tests, build, then accessibility,
# analytics-privacy and performance passes against a local preview server
bun run verify

# Regenerate the favicon, PWA icons and share image from src/lib/mark.ts
bun run brand
```

`bun run a11y` on its own expects a preview server on port 4173
(`bun run build && bun run preview`). It scans onboarding, the calculator
with each section open, and Compare, at mobile and desktop widths, in the
light and dark themes.

`bun run privacy` needs the same preview server. It drives the production
build, intercepts every request to PostHog and fails if a rate, a salary, a
result, a scenario name, clicked text or an element attribute is in any of
them. The privacy copy on the site depends on it passing.

## Deployment

Pushing to `main` deploys to GitHub Pages at https://celery.info
(`.github/workflows/deploy.yml`, custom domain in `public/CNAME`). The deploy
job waits for typecheck, lint, unit tests and end-to-end tests.

### Analytics

PostHog is loaded after the page is idle, in production builds only. It is
configured with two build-time variables (see `.env.example`):
`VITE_PUBLIC_POSTHOG_KEY` and `VITE_PUBLIC_POSTHOG_HOST`. Without a key no
analytics code runs. Named events live in `src/lib/analytics.ts` and carry
only country, employment type, currency code and scenario count. Autocapture
runs with `mask_all_text` and `mask_all_element_attributes`, the scenario
tabs and the pay stub are `ph-no-capture`, and session recording is disabled
in code.

## Tax Data Sources

- Canada: 2026 federal and provincial tax brackets
- USA: 2026 federal and state tax brackets (single filer), standard deduction
- Canada: Federal and provincial basic personal amounts (BPA)
- Payroll taxes: CPP/EI (CA), FICA (US)
- Self-employment: CPP/CPP2 (CA), Social Security + Medicare (US)

Update steps and sources are in `docs/TAX_DATA_UPDATE.md`. Provincial and state brackets are approximate.

**Disclaimer**: Tax estimates are rough approximations. Assumes single filer with no deductions or credits. Consult a tax professional for accurate calculations.

## License

MIT
