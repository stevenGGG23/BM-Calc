/**
 * Keeps the calculators working with weak or no signal. It stores the whole site in the browser on the
 * first visit. src/app/sw.js/route.ts fills in the three lists below and serves this file as /sw.js.
 */
const VERSION = "__VERSION__";
const PAGES = ["__PAGES__"];
const FILES = ["__FILES__"];

const STORE = `house-flip-${VERSION}`;
const SLOW_MS = 3000;

self.addEventListener("install", (event) => {
  // Pages come straight from the network, so a new version can never store an old page.
  const pages = PAGES.map((path) => new Request(path, { cache: "reload" }));
  event.waitUntil(caches.open(STORE).then((store) => store.addAll([...pages, ...FILES])));
});

self.addEventListener("activate", (event) => {
  const removeOldVersions = async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("house-flip-") && name !== STORE).map((name) => caches.delete(name)));
    await self.clients.claim();
  };
  event.waitUntil(removeOldVersions());
});

// A new version waits until the open page says so. Until then the old version keeps all of its own files.
self.addEventListener("message", ({ data, ports }) => {
  if (data === "which-version") ports[0].postMessage(VERSION);
  if (data === "use-new-version") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  if (request.mode === "navigate") event.respondWith(openPage(request));
  else if (FILES.includes(pathname)) event.respondWith(openFile(request));
});

/** The newest page when there is a good connection, or the stored one when there is not. */
async function openPage(request) {
  const store = await caches.open(STORE);
  const stored = await store.match(request, { ignoreSearch: true });
  const online = fetch(request);
  if (!stored) return online.catch(async () => (await store.match("/")) ?? Response.error());

  const tooSlow = new Promise((resolve) => setTimeout(resolve, SLOW_MS));
  const answer = await Promise.race([online.catch(() => undefined), tooSlow]);
  return answer && answer.status < 500 ? answer : stored;
}

/** Files have a code in their name that changes with their contents, so a stored one is never out of date. */
async function openFile(request) {
  const store = await caches.open(STORE);
  return (await store.match(request, { ignoreSearch: true })) ?? fetch(request);
}
