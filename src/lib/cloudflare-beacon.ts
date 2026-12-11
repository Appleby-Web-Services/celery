/*
  Cloudflare Web Analytics: cookieless page-view counts, shown in the
  Cloudflare dashboard under Analytics & Logs > Web Analytics.

  Off unless the build has VITE_CF_BEACON_TOKEN, the site token from that
  page's "Manage site" > JS snippet. The token is public: it only says which
  site the counts belong to. The deploy workflow reads it from the repo
  variable CF_BEACON_TOKEN.

  If this domain's DNS is ever proxied through Cloudflare with automatic
  setup on, Cloudflare injects its own copy of this script. Empty the
  variable then, or every visit is counted twice.

  The script loads after the page, sends no cookies, and is skipped in dev
  and in automated browsers so test runs never count as visits.
*/
const TOKEN: string | undefined = import.meta.env.VITE_CF_BEACON_TOKEN;
const BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";

export function initCloudflareBeacon(): void {
  if (import.meta.env.DEV || !TOKEN || navigator.webdriver) return;
  if (document.querySelector("script[data-cf-beacon]")) return;

  const script = document.createElement("script");
  script.defer = true;
  script.src = BEACON_SRC;
  /* spa: count client-side route changes as page views too. */
  script.dataset.cfBeacon = JSON.stringify({ token: TOKEN, spa: true });
  document.head.appendChild(script);
}
