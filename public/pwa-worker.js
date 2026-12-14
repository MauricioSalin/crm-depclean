const portal = self.DEPCLEAN_PWA_PORTAL || "crm";
const isFleet = (url) => url.pathname === "/frotas" || url.pathname.startsWith("/frotas/");
const belongsToPortal = (url) => url.origin === self.location.origin && isFleet(url) === (portal === "frotas");
const defaultNotifications = portal === "frotas" ? "/frotas/notificacoes" : "/notificacoes";
const cachePrefix = `depclean-${portal}-assets-`;
const cacheName = `${cachePrefix}v2`;
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(cachePrefix) && name !== cacheName).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("push", (event) => {
  const payload = getPushPayload(event);
  const title = payload.title || "Depclean";
  const options = {
    body: payload.body || "",
    icon: payload.icon || "/pwa-icon-192.png",
    badge: payload.badge || "/pwa-maskable-192.png",
    tag: payload.tag || `depclean-${portal}-notification`,
    data: {
      url: payload.url || defaultNotifications,
      ...(payload.data || {}),
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const notificationId = event.notification.data?.notificationId;
  let target = new URL(event.notification.data?.url || defaultNotifications, self.location.origin);
  if (!belongsToPortal(target)) target = new URL(defaultNotifications, self.location.origin);
  if (notificationId) {
    target.searchParams.set("readNotification", notificationId);
  }
  const targetUrl = target.href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });

    for (const client of windows) {
      if (!belongsToPortal(new URL(client.url))) continue;

      client.postMessage({
        type: "DEPCLEAN_PUSH_NOTIFICATION_CLICKED",
        portal,
        notificationId,
      });
      await client.navigate(targetUrl);
      return client.focus();
    }

    return self.clients.openWindow(targetUrl);
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;

  // Next.js manages its build assets through HTTP caching. Development chunk
  // URLs are reused across edits, so PWA cache-first would execute stale code.
  if (requestUrl.pathname.startsWith("/_next/")) return;
  if (requestUrl.pathname.startsWith("/api/") || requestUrl.pathname.startsWith("/login") || requestUrl.pathname.includes("manifest") || requestUrl.pathname.endsWith("sw.js")) return;
  const staticAsset = /\.(png|svg|ico|woff2?)$/.test(requestUrl.pathname);
  if (!staticAsset) return;
  event.respondWith((async () => {
    let cache;
    try {
      cache = await caches.open(cacheName);
      const cached = await cache.match(event.request);
      if (cached) return cached;
    } catch { /* Private browsing or unavailable storage must not break the app. */ }
    const response = await fetch(event.request);
    if (cache && response.ok && response.type === "basic") {
      try { await cache.put(event.request, response.clone()); } catch { /* Network response remains usable. */ }
    }
    return response;
  })());
});

function getPushPayload(event) {
  if (!event.data) return {};

  try {
    return event.data.json();
  } catch {
    return {
      body: event.data.text(),
    };
  }
}
