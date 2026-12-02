# Celery Status

_As of 2026-12-02, on branch `launch/tax-data`, cut from `main` at bb5e825 (not merged or deployed)._

Celery is live at https://celery.info from `main`, with the bug-fix and
design passes (`launch/finish-unfinished`, `launch/design`) deployed.
`launch/seo-qa` is the pre-launch QA and search-readiness pass. The items
marked "this branch" below reach the live site when it is merged.

Levels follow `~/dev/.claude/reference/definition-of-done.md`.

---

## Done

What works and has been checked on this branch.

**Product**

- [x] Hourly, salary and monthly-retainer inputs; contractor and employee
      employment types (there is no corporation mode)
- [x] Tax estimates for the US (federal + state) and Canada (federal +
      provincial), with payroll or self-employment contributions. On
      `launch/tax-data` every figure is taken from an official source listed
      in `src/data/tax/sources.json`: all 13 provinces and territories, and
      real brackets, deductions and exemptions for every state with an income
      tax and DC. Eight states and Quebec contractors are marked approximate
      on the result; `docs/TAX_DATA_UPDATE.md` says why
- [x] Tax year follows the place: 2027 where it is published (Canada outside
      Quebec, US federal, the no-wage-tax states, Indiana, Mississippi,
      Montana), 2026 elsewhere, with a year picker where a place has both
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
- [x] A scenario nobody has named is called after its inputs ("$85/hr in
      California") and follows them when the pay basis, currency or region
      changes (this branch; it used to keep an old hourly rate)
- [x] Ten tabs scroll inside the tab strip at any width (this branch; at
      1024px the page used to be 483px too wide)
- [x] The saved theme is applied before first paint (this branch; dark
      visits used to open on a cream frame)
- [x] PWA: installable, works offline after first visit
- [x] State is saved in localStorage (there is no URL or shareable state)

**Quality**

- [x] `bun run typecheck` and `bun run lint` clean
- [x] 166 unit tests passing (Vitest, 11 files), including hand-worked tax
      cases and a data-integrity test
- [x] 60 end-to-end tests passing (Playwright, Chromium), each with PostHog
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
- [x] Deploy waits for typecheck, lint, unit and e2e tests
- [x] Daily uptime check workflow
- [x] Title, meta description, canonical, robots meta, Open Graph and
      Twitter tags with image alt text, JSON-LD (WebSite, WebApplication,
      Organization), robots.txt
- [x] `sitemap.xml` written at build time with the commit date as `lastmod`
      (this branch)
- [x] `favicon.ico`, a `404.html` in the site's own style, `llms.txt`, and a
      `<noscript>` description for readers without JavaScript (this branch)
- [x] Lighthouse, mobile preset, production on 2026-12-02: accessibility
      100, best practices 100, SEO 100; performance 97 and 100 on two quiet
      runs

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
- [x] `favicon.ico` and `404.html` are generated from the same mark by
      `bun run brand` (this branch)
- [x] Share image shows a real result: $85/hr -> $108,277 take-home
      (was $104,765 before the tax data was corrected),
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
      `currency_switched`
- [ ] Confirm the events arrive in the PostHog project after deploy
- [ ] Referral / UTM tracking checked

**Search**

Checked 2026-12-02: the site has no `google-site-verification` or
`msvalidate.01` meta tag, no verification file in `public/`, and no TXT
record on `celery.info`. Nothing is verified yet.

- [x] IndexNow key file and `bun run indexnow` in the repo (this branch).
      The key file is `public/d60bce4a6ce4f3690c256456e3a20b53.txt`
- [ ] Run `bun run indexnow` once this branch is deployed. The deploy
      workflow also tries it after every deploy
- [ ] Google Search Console verified, sitemap submitted
  1. Open https://search.google.com/search-console and add a property.
     Choose "Domain" and enter `celery.info`.
  2. Google shows a TXT record (`google-site-verification=...`). Add it at
     the DNS host for `celery.info`, on the root (`@`), then press Verify.
     DNS covers http, https and www in one go.
  3. No DNS access? Add a "URL prefix" property for `https://celery.info/`
     instead, choose the "HTML tag" method, paste the `content` value into
     the commented `google-site-verification` tag in `index.html`,
     uncomment it, merge and deploy, then press Verify.
  4. In the property, open Sitemaps and submit
     `https://celery.info/sitemap.xml`.
  5. Open URL inspection, enter `https://celery.info/`, and press Request
     indexing.
- [ ] Bing Webmaster Tools verified
  1. Open https://www.bing.com/webmasters and sign in.
  2. If Search Console is verified, choose "Import from Google Search
     Console". That verifies the site and brings the sitemap with it.
  3. Otherwise add `https://celery.info/` by hand, choose the "HTML meta
     tag" method, paste the `content` value into the commented
     `msvalidate.01` tag in `index.html`, uncomment it, merge and deploy,
     then press Verify. Submit `https://celery.info/sitemap.xml` under
     Sitemaps.
- [ ] Confirm pages appear in search results (search `site:celery.info` a
      few days after the steps above)

**Landing and support**

- [x] Tax disclaimer and privacy section on the page
- [x] Privacy section shows at every width
- [x] Support channel on the site: "Report a wrong number" links to GitHub
      Issues
- [ ] Screenshot or demo above the fold

**Launch**

- [x] Merge and deploy `launch/finish-unfinished` and `launch/design`
- [x] Merge `launch/seo-qa`
- [ ] Merge and deploy `launch/tax-data`, then run `bun run indexnow`
- [ ] Re-open the approximate states and add the remaining 2027 figures in
      January 2027, following `docs/TAX_DATA_UPDATE.md`
- [ ] Retake `docs/screenshot.png`: it still shows the old $104,765 figure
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
- [ ] **What a search engine sees on a first visit.** A crawler lands on
      the one-sentence onboarding screen, so the rendered page has about 40
      words. The model list, privacy section and FAQ only appear after "Show
      my take-home". Showing them below the onboarding sentence would give
      crawlers real text and would allow FAQ structured data, which is left
      out for now because the FAQ is not visible on that first screen. It
      changes the first screen, so it is a design call.
- [ ] **Copyright line.** The footer has none. Decide whose name goes on it
      (Andrew Appleby or Appleby Web Services).
- [ ] **Number inputs for extras show "15000", not "15,000".** The salary
      field formats with commas; the extras fields are plain number inputs.
- [ ] **The 404 page sets the wordmark in the system monospace font.** The
      app's JetBrains Mono ships inside the hashed bundle, which a static
      page cannot link to. Copying one font file into `public/fonts/` would
      fix it for about 30 KB.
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
