# Celery - Salary Calculator

## Overview
A salary calculator that converts an hourly rate, salary or monthly retainer to annual take-home pay, with tax estimates for USA and Canada. Scenarios are saved in the browser. Works offline as a PWA.

Current state and open decisions: `STATUS.md`.

**Live**: https://celery.info
**Repo**: https://github.com/applebya/celery

## Tech Stack
- React 19 + TypeScript (strict mode)
- Vite 7 with @tailwindcss/vite
- shadcn/ui components (Radix primitives)
- Vitest for unit tests (93)
- Playwright for E2E tests (39, Chromium)
- PostHog for analytics (production builds only; `src/lib/analytics.ts`)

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
bun run verify       # typecheck + lint + unit + build + a11y + perf
```

## Architecture

### State Management
- Scenarios (up to 10) live in `useScenarios`, persisted to localStorage under `celery-scenarios`
- There is no URL state and nothing is shareable by link
- Location (country, region) is global: changing it updates every scenario, and new scenarios inherit it
- The browser locale only picks the starting location for a first visit; it never overrides a saved one
- React state for UI interactions

### Key Files
- `src/App.tsx` - Onboarding, scenario tabs, location selector
- `src/components/Calculator.tsx` - Main calculator UI (largest component)
- `src/components/CompareView.tsx` - Side-by-side scenario cards
- `src/lib/compensation.ts` - The one place compensation is calculated; both views call it
- `src/lib/calculate.ts` - Hours, gross/net helpers, currency formatting
- `src/lib/tax.ts` - Tax bracket calculations
- `src/data/tax-brackets-2026.ts` - Current tax data
- `src/hooks/` - Custom React hooks

### Data Flow
1. User picks an employment type (contractor hourly, contractor retainer, employee hourly, employee salary; there is no corporation mode) and enters a rate, salary or retainer
2. `calculateCompensation` (via the `useCalculation` hook) computes gross, extras and tax in the pay currency
3. `calculateTakeHome` converts to the home currency when it differs and re-runs tax on the converted amount
4. Calculator and Compare both render from that result, so they always agree

## Testing Patterns
- Unit tests: `*.test.ts` files alongside source
- E2E tests: `e2e/` folder with Playwright
- Use `data-testid` attributes for reliable E2E selectors
- `AnimatedNumber` animates its digits; read `data-value` (or the non-`aria-hidden` text) for the exact figure rather than waiting on the animation
- Playwright runs are treated as bots by PostHog and send nothing, but block `posthog.com` anyway when driving a production build

## Conventions
- Functional components with hooks
- TypeScript strict mode (no `any`)
- Tailwind for styling, shadcn/ui for components
- Conventional commits preferred

## Tax Data
Tax brackets are for **2026** estimates. Sources:
- USA: IRS 2026 inflation adjustments, SSA wage base
- Canada: CRA T4032 payroll tables (January 2026), Revenu Quebec
- Provincial and state brackets are approximate; see `docs/TAX_DATA_UPDATE.md`

**Disclaimer**: This is for estimation only, not tax advice.

## PWA Features
- Offline-capable via Workbox service worker
- Exchange rate caching (24hr)
- Installable on mobile/desktop
