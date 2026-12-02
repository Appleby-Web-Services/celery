// PostHog configuration via environment variables
// Create a .env file with VITE_PUBLIC_POSTHOG_KEY and VITE_PUBLIC_POSTHOG_HOST
const POSTHOG_KEY = import.meta.env.VITE_PUBLIC_POSTHOG_KEY;
const POSTHOG_HOST =
  import.meta.env.VITE_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

type PostHog = (typeof import("posthog-js"))["default"];

let posthog: PostHog | null = null;

/* Events fired before the module finishes loading are held here rather than
   dropped, then flushed in order once PostHog is live. */
let pending: [string, Record<string, unknown> | undefined][] = [];

/*
  PostHog is loaded dynamically, after the page is idle.

  Imported statically it landed in the entry chunk, so the analytics client
  had to download, parse and execute before anything could paint — and it
  then pulled another ~46 KB of add-on scripts on top. None of that is worth
  a share of LCP on a page whose whole job is to show a number.
*/
export function initAnalytics() {
  if (import.meta.env.DEV || !POSTHOG_KEY) return;

  const start = () => {
    void import("posthog-js").then(({ default: ph }) => {
      ph.init(POSTHOG_KEY, {
        api_host: POSTHOG_HOST,
        capture_pageview: true,
        capture_pageleave: true,
        /* Surveys (33 KB) and dead-click autocapture (9 KB) are the two
           heaviest add-ons and neither is used by this site. */
        disable_surveys: true,
        capture_dead_clicks: false,
        /* Autocapture records that something was clicked, never what it
           said. Without these two flags a click sends the element's text
           and attributes, which here means a tab named "$123/hr in
           California" or a row of the pay stub. The privacy copy promises
           figures stay in the browser; tools/audit-analytics.ts holds the
           build to that. */
        mask_all_text: true,
        mask_all_element_attributes: true,
        /* Never record sessions, whatever the PostHog project is set to. */
        disable_session_recording: true,
      });
      posthog = ph;
      for (const [event, properties] of pending) ph.capture(event, properties);
      pending = [];
    });
  };

  /* Idle if the browser offers it, with a timeout so the call still happens
     on a page that never goes idle; a plain delay otherwise. */
  if ("requestIdleCallback" in window) {
    requestIdleCallback(start, { timeout: 5000 });
  } else {
    setTimeout(start, 2000);
  }
}

// Helper to track custom events
export function trackEvent(
  event: string,
  properties?: Record<string, unknown>,
) {
  if (import.meta.env.DEV || !POSTHOG_KEY) return;
  if (posthog) posthog.capture(event, properties);
  else pending.push([event, properties]);
}

/*
  Named product events.

  Properties are deliberately coarse: which country and what kind of
  employment, never a rate, a salary, a region or a scenario name.

  Autocapture is masked in initAnalytics above, so a click is recorded as a
  tag name and CSS classes with no text and no attributes. The scenario tabs
  and the pay stub also carry `ph-no-capture`, which drops clicks on them
  altogether.
*/
interface CoarseContext {
  country: string;
  employmentType: string;
  currency: string;
}

const coarse = ({ country, employmentType }: CoarseContext) => ({
  country,
  employment_type: employmentType,
});

export const analytics = {
  onboardingCompleted: (state: CoarseContext) =>
    trackEvent("onboarding_completed", coarse(state)),
  calculationChanged: (state: CoarseContext) =>
    trackEvent("calculation_changed", coarse(state)),
  scenarioAdded: (scenarioCount: number) =>
    trackEvent("scenario_added", { scenario_count: scenarioCount }),
  compareOpened: (scenarioCount: number) =>
    trackEvent("compare_opened", { scenario_count: scenarioCount }),
  currencySwitched: (state: CoarseContext) =>
    trackEvent("currency_switched", {
      ...coarse(state),
      currency: state.currency,
    }),
};
