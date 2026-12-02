# Celery Status

_As of 2026-12-01, on branch `launch/design`, which sits on top of `launch/finish-unfinished` (neither merged nor deployed)._

Celery is live at https://celery.info from `main`. `launch/finish-unfinished` fixed the
objective bugs an audit found; `launch/design` is the design and branding
pass on top of it. Nothing below is on the live site until both are merged.

Levels follow `~/dev/.claude/reference/definition-of-done.md`.

---

## Done

What works and has been checked on this branch.

**Product**

- [x] Hourly, salary and monthly-retainer inputs; contractor and employee
      employment types (there is no corporation mode)
- [x] 2026 tax estimates for the US (federal + state) and Canada (federal +
      provincial), with payroll or self-employment contributions
- [x] Work schedule, time off, and extras (bonus, sign-on, stipend, employer
      match, equity)
- [x] Up to 10 saved scenarios; Compare is one table with a difference
      column and a one-line verdict
- [x] The result is a pay stub: one line per deduction, take-home under a
      double rule, per-period amounts on a tear-off counterfoil. It copies to
      the clipboard as an image, or downloads as a PNG
- [x] On a phone, take-home stays pinned to the bottom of the screen until
      the stub is in view
- [x] Pay currency different from home currency: tax is run on the converted
      amount, and Compare shows the same numbers as the calculator
- [x] Live exchange rates (Frankfurter) with a visible notice when the
      built-in approximate rates are standing in
- [x] Location is asked once, saved, and no longer reset by the browser
      locale on reload; new scenarios inherit it
- [x] Fits a 390px phone with no sideways page scroll; scenario delete and
      rename work by touch
- [x] Scenario tabs are buttons: Tab, Enter and F2 select and rename them
- [x] With country "another country", a scenario stays in its own currency
- [x] An eleventh scenario is refused cleanly at the cap of 10
- [x] PWA: installable, works offline after first visit
- [x] State is saved in localStorage (there is no URL or shareable state)

**Quality**

- [x] `bun run typecheck` and `bun run lint` clean
- [x] 106 unit tests passing (Vitest, 10 files)
- [x] 50 end-to-end tests passing (Playwright, Chromium), each with PostHog
      blocked and exchange rates mocked
- [x] axe scan clean across onboarding, calculator (every section) and
      Compare at mobile and desktop widths, in light and dark
      (`bun run a11y`, 36 states)
- [x] `bun run privacy` intercepts what the production build sends to PostHog
      and fails on any figure, scenario name, clicked text or attribute
- [x] `bun run verify` runs typecheck, lint, unit tests, build, a11y,
      analytics privacy and perf

**Infrastructure**

- [x] Deployed to https://celery.info via GitHub Pages
- [x] Deploy now waits for typecheck, lint, unit and e2e tests (takes effect
      once this branch is on `main`)
- [x] Daily uptime check workflow
- [x] Title, meta description, Open Graph tags, JSON-LD, favicon, robots.txt,
      sitemap.xml

**Honesty**

- [x] Onboarding says tax results are estimates, not "the correct" brackets
- [x] PostHog autocapture masks clicked text and attributes, so the privacy
      copy can say "your figures stay in your browser; anonymous usage
      analytics are collected", and does: onboarding, footer, FAQ, JSON-LD
- [x] The footer lists what the tax model does and what it leaves out, line
      by line against `src/lib/tax.ts`

**Brand**

- [x] One mark (`src/lib/mark.ts`), used in the header, favicon, PWA icons
      (with a separate maskable one), apple-touch icon, share image and as the
      stamp on the pay stub. `bun run brand` regenerates all of them
- [x] Share image shows a real result: $85/hr -> $104,765 take-home,
      California, computed by the app's own code
- [x] Manifest colours are the app's cream and green
- [x] Tagline: "Salary calculator. Spelled wrong on purpose."

---

## Done-Done

Go-to-market. Mostly not started; boxes are ticked only where there is
evidence in the repository.

**Analytics**

- [x] PostHog capturing page views in production
- [x] Named events for the main actions: `onboarding_completed`,
      `calculation_changed`, `scenario_added`, `compare_opened`,
      `currency_switched` (on this branch; live after merge)
- [ ] Confirm the events arrive in the PostHog project after deploy
- [ ] Referral / UTM tracking checked

**Search**

- [ ] Google Search Console verified, sitemap submitted
- [ ] Bing Webmaster Tools verified
- [ ] Confirm pages appear in search results

**Landing and support**

- [x] Tax disclaimer and privacy section on the page
- [x] Privacy section shows at every width
- [x] Support channel on the site: "Report a wrong number" links to GitHub
      Issues
- [ ] Screenshot or demo above the fold

**Launch**

- [ ] Merge and deploy `launch/finish-unfinished` and `launch/design`
- [ ] After deploy, check the share image in a link-preview debugger; caches
      hold the old one
- [ ] Reddit (r/webdev, r/reactjs, r/SideProject)
- [ ] Hacker News "Show HN"
- [ ] Product Hunt
- [ ] Error tracking (none installed)

---

## Open decisions

Things this branch deliberately did not decide.

- [ ] **Provincial/state bracket accuracy and the 2027 tax year.** Federal
      figures were last verified 2026-02-04 (`docs/TAX_DATA_UPDATE.md`);
      regional brackets are approximate and the UI says so. The data file is
      `tax-brackets-2026.ts` and 2027 starts in a month. Decide whether to
      audit the regional data, and when to add 2027 (and whether to keep 2026
      selectable).
- [ ] **Per-scenario location.** Location is global: changing it rewrites
      every scenario, so "this job in Ontario vs that job in Texas" cannot be
      compared. New scenarios inherit the current location for the same
      reason. Making it per-scenario changes the nav, the data model and
      Compare.
- [ ] **The shelved `wip/feb-2026-scenarios` branch.** One commit of
      February work (new-scenario flow, compensation insights, an analytics
      rework; 38 files) parked off `main`. It will conflict with this branch
      in `App.tsx`, `Calculator.tsx` and `lib/analytics.ts`. Finish it, mine
      it for parts, or delete it.

- [ ] **Taste calls from the design pass.** Each is one constant or one file:
      the tagline (`src/lib/brand.ts`), the mark's drawing and its two greens
      (`src/lib/mark.ts`), whether the share image leads with the California
      contractor example, and whether "Saved in this browser" should show at
      all.
- [ ] **`user-added-files/logo-lg.png`** is still untracked in the repo
      root. Nothing uses it. Keep it somewhere else or delete it.
- [ ] **`CLAUDE.md` was left alone by the design pass** and still gives the
      old test counts (93 / 39) and calls Compare "side-by-side scenario
      cards". It should also say: import `test` from `e2e/fixtures.ts`;
      employment type is a radio group; `bun run privacy` and `bun run brand`
      exist.
- [ ] **Conversion fee is shown, not subtracted.** The fee line under
      take-home says so. Folding it into take-home is a change to the maths.

---

## Known limits

- Tax brackets are updated by hand each year
- Single filer, no deductions or credits beyond the standard/basic amounts
- PWA only, no native app
- Chromium is the only browser in the e2e run
- "Copy as image" falls back to a download where the browser has no image
  clipboard (Firefox by default); the fallback is tested, Safari is not
