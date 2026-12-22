/* Chavruta service worker: app-shell precache, network-first data, cache-first static assets. */
"use strict";

const CACHE_VERSION = "v23-data-sources-corr-text-20261222";
const SHELL_CACHE = "chavruta-shell-" + CACHE_VERSION;
const ASSET_CACHE = "chavruta-assets-" + CACHE_VERSION;
const DATA_CACHE = "chavruta-data-" + CACHE_VERSION;
// Full-text reader chunks (data/text/**, versioned by ?v=): cache-first, kept across shell updates,
// capped so offline reading never grows without bound (oldest chunks are dropped first).
const TEXT_CACHE = "chavruta-text-v1";
const TEXT_CACHE_MAX = 120;
const ALL_CACHES = [SHELL_CACHE, ASSET_CACHE, DATA_CACHE, TEXT_CACHE];

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./app.css",
  "./app.js",
  "./daily-anchors.js",
  "./references-adapter.js",
  "./print.css",
  "./personalize.js",
  "./personalize.css",
  "./combined.css",
  "./mobile.css",
  "./mobile.js",
  "./manifest.webmanifest",
  "./pwa.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-192.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set(ALL_CACHES);
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("chavruta-") && !keep.has(key))
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

function isSameOrigin(url) {
  return url.origin === self.location.origin;
}

function isTextRequest(url) {
  return url.pathname.indexOf("/data/text/") !== -1 && /\.js$/i.test(url.pathname) && !/\/data\/text\/index\.js$/i.test(url.pathname);
}

async function trimCache(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function textFirst(request) {
  const cache = await caches.open(TEXT_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    // A new version of the same file replaces the old one.
    const path = new URL(request.url).pathname;
    for (const key of await cache.keys()) if (new URL(key.url).pathname === path) await cache.delete(key);
    await cache.put(request, response.clone());
    trimCache(TEXT_CACHE, TEXT_CACHE_MAX);
  }
  return response;
}

function isDataRequest(url) {
  return url.pathname.indexOf("/data/") !== -1 && /\.(?:js|json|jsonl)$/i.test(url.pathname);
}

function isStaticAsset(url) {
  if (url.pathname.endsWith("/sw.js")) return false;
  if (isDataRequest(url)) return false;
  return /\.(?:css|js|woff2?|ttf|otf|png|svg|ico|webp|jpe?g|gif|webmanifest)$/i.test(url.pathname);
}

function isHtmlRequest(request, url) {
  if (request.mode === "navigate") return true;
  if (request.destination === "document") return true;
  return /\.html?$/i.test(url.pathname) || url.pathname.endsWith("/chavruta-app/");
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (isHtmlRequest(request, new URL(request.url))) {
      const fallback = await cache.match("./index.html") || await cache.match("./");
      if (fallback) return fallback;
    }
    throw err;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    cache.put(request, response.clone());
  }
  return response;
}

// Opt-in Cross-Origin Isolation (COI) for pro-tts multi-threaded WASM (only when 'pro-state'/'coi-device' is set).
const COI_DEST = new Set(["document", "iframe", "worker", "sharedworker", "script"]);
let coiDevice = null;
async function isCoiEnabled() {
  if (coiDevice === null) {
    try {
      coiDevice = (await caches.has("pro-state")) && !!(await (await caches.open("pro-state")).match("coi-device"));
    } catch { coiDevice = false; }
  }
  return !!coiDevice;
}
function addCoiHeaders(response) {
  if (!response || response.type === "opaque" || response.status === 0) return response;
  const h = new Headers(response.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Embedder-Policy", "credentialless");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: h });
}
function respondWithOptionalCoi(event, promise) {
  if (!COI_DEST.has(event.request.destination)) { event.respondWith(promise); return; }
  event.respondWith(Promise.all([promise, isCoiEnabled().catch(() => false)]).then(([r, on]) => {
    if (!on) return r;
    try { return addCoiHeaders(r); } catch { return r; }
  }));
}
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "coi-device") coiDevice = null;
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  let url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }
  if (!isSameOrigin(url)) return;
  if (url.pathname.endsWith("/sw.js")) return;

  if (isHtmlRequest(request, url)) {
    respondWithOptionalCoi(event, networkFirst(request, SHELL_CACHE));
    return;
  }
  if (isTextRequest(url)) {
    event.respondWith(textFirst(request));
    return;
  }
  if (isDataRequest(url)) {
    event.respondWith(networkFirst(request, DATA_CACHE));
    return;
  }
  if (isStaticAsset(url)) {
    respondWithOptionalCoi(event, cacheFirst(request, ASSET_CACHE));
  }
});
