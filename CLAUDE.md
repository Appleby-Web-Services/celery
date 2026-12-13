# Celery - Salary Calculator

## Overview
A salary calculator that converts an hourly rate, salary or monthly retainer to annual take-home pay, with tax estimates for USA and Canada. Scenarios are saved in the browser. Works offline as a PWA.

Current state and open decisions: `STATUS.md`.

**Live**: https://celery.info
**Repo**: https://github.com/Appleby-Web-Services/celery

## Tech Stack
- React 19 + TypeScript (strict mode)
- Vite 7 with @tailwindcss/vite
- shadcn/ui components (Radix primitives)
- Vitest for unit tests (166)
- Playwright for E2E tests (60, Chromium)
- Cloudflare Web Analytics for cookieless visit counts (production builds only; `src/lib/cloudflare-beacon.ts`). No product analytics: PostHog was removed on purpose (income privacy), so don't add it back

## Key Commands
```bash
bun install          # Install dependencies
bun run dev          # Dev server at localhost:5173
bun run build        # Type-check + production build
bun run test         # Unit tests (watch mode)
bun run test:run     # Unit tests (single run)
bun run test:e2e     # Playwright E2E tests
bun run lint         # ESLint
bun run typecheck    # tsc, no emit
bun run a11y         # axe scan of every view; needs `bun run preview` on :4173
bun run privacy      # fails if a request goes to an unnamed site or carries a figure or name; needs the preview server
bun run verify       # typecheck + lint + unit + build + a11y + privacy + perf
bun run brand        # regenerate favicon, icons, share image and 404.html from src/lib/mark.ts
bun run indexnow     # tell IndexNow search engines the site changed (after a deploy)
```

## Architecture

### State Management
- Scenarios (up to 10) live in `useScenarios`, persisted to localStorage under `celery-scenarios`
- There is no URL state and nothing is shareable by link
- Location (country, region) is global: changing it updates every scenario, and new scenarios inherit it
- The browser locale only picks the starting location for a first visit; it never overrides a saved one
- A scenario the user has not named takes its name from its inputs ("$85/hr in California") and follows them; a typed name is never replaced
- React state for UI interactions

### Key Files
- `src/App.tsx` - Onboarding (one sentence), scenario tabs, location selector
- `src/components/Calculator.tsx` - Inputs (largest component); employment type is a radio group
- `src/components/PayStub.tsx` - The result, drawn as a pay stub
- `src/lib/stub.ts` - The stub as data; the page and the copied image both draw from it. Also names scenarios (`scenarioAutoName`)
- `src/lib/stubImage.ts` - Draws the stub to a canvas for "Copy as image" and "Download PNG"
- `src/components/CompareView.tsx` - One table: a column per scenario, a difference (or spread) column and a one-line verdict
- `src/lib/mark.ts` - The one logo; every icon is generated from it
- `src/lib/compensation.ts` - The one place compensation is calculated; both views call it
- `src/lib/calculate.ts` - Hours, gross/net helpers, currency formatting
- `src/lib/tax.ts` - Tax formulas (CRA T4127 for Canada, Form 1040 and each state's return for the US). No figures
- `src/data/tax/<year>.ts` - One year's tax figures; `index.ts` is the only way in and picks the year per place
- `src/data/tax/sources.json` - Where every figure came from
- `src/hooks/` - Custom React hooks

### Data Flow
1. User picks an employment type (contractor hourly, contractor retainer, employee hourly, employee salary; there is no corporation mode) and enters a rate, salary or retainer
2. `calculateCompensation` (via the `useCalculation` hook) computes gross, extras and tax in the pay currency
3. `calculateTakeHome` converts to the home currency when it differs and re-runs tax on the converted amount
4. Calculator and Compare both render from that result, so they always agree

## Testing Patterns
- Unit tests: `*.test.ts` files alongside source
- E2E tests: `e2e/` folder with Playwright. Import `test` and `expect` from `e2e/fixtures.ts`, not `@playwright/test`: the fixture blocks the Cloudflare beacon and mocks exchange rates
- Use `data-testid` attributes for reliable E2E selectors
- `AnimatedNumber` animates its digits; read `data-value` (or the non-`aria-hidden` text) for the exact figure rather than waiting on the animation
- The Cloudflare beacon skips automated browsers, but block `cloudflareinsights.com` anyway when driving a production build

## Conventions
- Functional components with hooks
- TypeScript strict mode (no `any`)
- Tailwind for styling, shadcn/ui for components
- Conventional commits preferred

## Search and Brand Assets
- `index.html` holds the title, description, Open Graph, Twitter and JSON-LD tags, and a commented slot for the Google and Bing verification tags
- `sitemap.xml` is written at build time by a small plugin in `vite.config.ts`; its `lastmod` is the date of the commit being built. There is no `public/sitemap.xml`
- `public/404.html` and `public/favicon.ico` are generated by `bun run brand`; edit `scripts/generate-brand.ts`, not the output
- The inline script at the top of `index.html` applies the saved theme before first paint. It mirrors `src/hooks/useTheme.ts`; change both together
- `public/d60bce4a6ce4f3690c256456e3a20b53.txt` is the IndexNow key file. It is public by design

## Tax Data
- Years 2026 and 2027. A year file lists only the places whose figures were officially published; a place missing from a year uses its latest year (`resolveTaxYear`). In December 2026, 2027 covers Canada outside Quebec, US federal tax, the no-wage-tax states and Indiana, Mississippi and Montana
- Every figure comes from a primary source (CRA, Revenu Québec, IRS, SSA, state departments of revenue) recorded in `src/data/tax/sources.json`. Do not write a tax figure from memory or from a secondary table
- A place whose figures could not be confirmed carries `approximate: { reason }` in the data; the pay stub shows the reason
- `src/data/tax/data.test.ts` checks bracket shape, coverage and that every non-approximate place has a source. `src/lib/tax.test.ts` holds hand-worked cases from the official tables; add one for any new rule
- The yearly update procedure and the list of known gaps are in `docs/TAX_DATA_UPDATE.md`
- The tax year follows the location (`taxYear` on every scenario, unset = latest)
- The footer's "What this does and doesn't model" lists are checked by hand against `src/lib/tax.ts`; change them when the model changes

**Disclaimer**: This is for estimation only, not tax advice.

## PWA Features
- Offline-capable via Workbox service worker
- Exchange rate caching (24hr)
- Installable on mobile/desktop
