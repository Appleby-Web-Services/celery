# Celery Status

_As of 2026-12-01, on branch `launch/finish-unfinished` (not yet merged or deployed)._

Celery is live at https://celery.info from `main`. This branch fixes the
objective bugs an audit found before the site is promoted. Nothing below is
on the live site until the branch is merged.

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
- [x] Up to 10 saved scenarios with a Compare view
- [x] Pay currency different from home currency: tax is run on the converted
      amount, and Compare shows the same numbers as the calculator
- [x] Live exchange rates (Frankfurter) with a visible notice when the
      built-in approximate rates are standing in
- [x] Location is asked once, saved, and no longer reset by the browser
      locale on reload; new scenarios inherit it
- [x] Fits a 390px phone with no sideways page scroll; scenario delete works
      by touch
- [x] PWA: installable, works offline after first visit
- [x] State is saved in localStorage (there is no URL or shareable state)

**Quality**

- [x] `bun run typecheck` and `bun run lint` clean
- [x] 93 unit tests passing (Vitest, 8 files)
- [x] 39 end-to-end tests passing (Playwright, Chromium)
- [x] axe scan clean across onboarding, calculator (every section) and
      Compare at mobile and desktop widths (`bun run a11y`, 16 states)
- [x] `bun run verify` runs typecheck, lint, unit tests, build, a11y and perf

**Infrastructure**

- [x] Deployed to https://celery.info via GitHub Pages
- [x] Deploy now waits for typecheck, lint, unit and e2e tests (takes effect
      once this branch is on `main`)
- [x] Daily uptime check workflow
- [x] Title, meta description, Open Graph tags, JSON-LD, favicon, robots.txt,
      sitemap.xml

**Honesty**

- [x] Onboarding says tax results are estimates, not "the correct" brackets
- [x] Privacy copy states that inputs are saved in the browser and that
      PostHog analytics and its cookie are in use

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
- [ ] Privacy section is hidden below the `md` breakpoint; on a phone only
      the FAQ answer and the onboarding line carry it
- [ ] Support channel named on the site (GitHub Issues exists, is not linked)
- [ ] Screenshot or demo above the fold

**Launch**

- [ ] Merge and deploy this branch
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
- [ ] **Branding and logo.** `user-added-files/logo-lg.png` is sitting
      untracked in the repo root; the logo, OG image and name treatment were
      left exactly as they are.
- [ ] **What PostHog autocapture may record.** Autocapture is on by default
      and sends the text and title of anything clicked. A tab auto-named
      "$50/hr in Ontario", a renamed scenario tab, and section headers that
      show amounts are all clickable, so those strings reach PostHog. The
      privacy copy now discloses that click labels are recorded. To be able
      to say figures never leave the browser, either mask text in autocapture
      (`mask_all_text`) or mark those elements `ph-no-capture`.
- [ ] **Home currency for "Other" countries.** With country set to Other the
      home currency falls back to CAD, so a EUR scenario is shown converted
      to CAD. Probably should be the chosen currency.
- [ ] **Keyboard access to scenario tabs.** Tabs are clickable `div`s:
      selecting and renaming a scenario needs a pointer. axe does not flag
      it; a keyboard user will.

---

## Known limits

- Tax brackets are updated by hand each year
- Single filer, no deductions or credits beyond the standard/basic amounts
- PWA only, no native app
- Chromium is the only browser in the e2e run
