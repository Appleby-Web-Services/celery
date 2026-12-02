/*
  Tells IndexNow (Bing, Yandex, Seznam, Naver and the others that share the
  protocol) that the site changed, so they recrawl it without waiting.

  It submits every URL in the deployed sitemap. The key is public by design:
  IndexNow proves ownership by fetching https://celery.info/<key>.txt and
  finding the key inside, so this refuses to submit until that file is live.

  Usage: bun run indexnow            submit
         bun run indexnow --dry-run  print what would be sent, send nothing
*/
const HOST = "celery.info";
const KEY = "d60bce4a6ce4f3690c256456e3a20b53";
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
const SITEMAP = `https://${HOST}/sitemap.xml`;
const ENDPOINT = "https://api.indexnow.org/indexnow";

const dryRun = process.argv.includes("--dry-run");

async function text(url: string): Promise<string> {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.text();
}

const sitemap = await text(SITEMAP);
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((match) => match[1]?.trim() ?? "")
  .filter((url) => url.startsWith(`https://${HOST}/`));
if (urlList.length === 0) throw new Error(`no URLs found in ${SITEMAP}`);

const body = { host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList };

if (dryRun) {
  console.log(`dry run: would POST to ${ENDPOINT}`);
  console.log(JSON.stringify(body, null, 2));
  process.exit(0);
}

/* Straight after a deploy the CDN can serve the old site for a minute, so
   the key file gets a few tries before this gives up. */
let liveKey = "";
for (let attempt = 0; attempt < 6 && liveKey.trim() !== KEY; attempt++) {
  if (attempt > 0) await new Promise((r) => setTimeout(r, 20_000));
  liveKey = await text(KEY_LOCATION).catch(() => "");
}
if (liveKey.trim() !== KEY) {
  throw new Error(
    `${KEY_LOCATION} is not serving the key yet. Deploy first, then run this again.`,
  );
}

const response = await fetch(ENDPOINT, {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify(body),
  signal: AbortSignal.timeout(15_000),
});

/* 200: accepted. 202: accepted, key check still pending. Anything else is a
   refusal, and the status says why (403 bad key, 422 URL not on this host,
   429 too many requests). */
if (response.status !== 200 && response.status !== 202) {
  throw new Error(
    `IndexNow refused the submission: ${response.status} ${await response.text()}`,
  );
}
console.log(
  `IndexNow accepted ${urlList.length} URL${urlList.length === 1 ? "" : "s"} (${response.status}): ${urlList.join(", ")}`,
);
