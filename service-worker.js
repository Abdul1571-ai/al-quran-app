/* ==========================================
AL-QURAN SERVICE WORKER
========================================== */

"use strict";

const CACHE_NAME = "alquran-app-v1";

const APP_FILES = [
"./",
"./index.html",
"./style.css",
"./script.js",
"./manifest.json",
"./icons/icon.svg"
];

/* INSTALL */

self.addEventListener("install", event => {
event.waitUntil(
caches.open(CACHE_NAME)
.then(cache => cache.addAll(APP_FILES))
.then(() => self.skipWaiting())
);
});

/* ACTIVATE */

self.addEventListener("activate", event => {
event.waitUntil(
caches.keys().then(keys => {
return Promise.all(
keys
.filter(key => key !== CACHE_NAME)
.map(key => caches.delete(key))
);
}).then(() => self.clients.claim())
);
});

/* FETCH */

self.addEventListener("fetch", event => {
const request = event.request;

if (request.method !== "GET") {
    return;
}

const url = new URL(request.url);

/* Only handle files from this app.
   Quran API requests are handled separately. */

if (url.origin !== self.location.origin) {
    return;
}

event.respondWith(
    caches.match(request).then(cachedResponse => {
        if (cachedResponse) {
            return cachedResponse;
        }

        return fetch(request).then(response => {
            if (
                response &&
                response.status === 200 &&
                response.type === "basic"
            ) {
                const copy = response.clone();

                caches.open(CACHE_NAME).then(cache => {
                    cache.put(request, copy);
                });
            }

            return response;
        }).catch(() => {
            if (request.mode === "navigate") {
                return caches.match("./index.html");
            }

            return new Response(
                "You are offline and this file is not available.",
                {
                    status: 503,
                    headers: {
                        "Content-Type": "text/plain"
                    }
                }
            );
        });
    })
);

});