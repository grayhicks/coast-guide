/* Coastal Eventures — offline shell. Cache-only: no analytics, no push, no
   background sync, no external origin. It precaches three same-origin files and serves them back,
   plus a version.txt probe it deliberately never caches (see the note in the fetch handler).
   Nothing here reports anything anywhere, which is a product guarantee, not an implementation
   detail — gate_pwa.js asserts it against this file. */
const CACHE = "gca-09c17390d56789da";

/* ⚠ 08/20 — THE APP IS ONE 4.5MB DOCUMENT AND THIS USED TO DOWNLOAD IT TWICE. The precache list
   was ["./", "./index.html", "./app.webmanifest"] fed to cache.addAll(). The first two are the
   SAME FILE under two URLs — both are needed as cache KEYS, because the fetch handler matches on
   the request URL and a launch from the installed icon asks for "./" while an in-app reload asks
   for "./index.html" — but addAll() treats them as two entries and issues two separate 4.5MB GETs.
   ⛔ AND THE COST IS NOT STORAGE, IT IS THE OWNER STARING AT THE OLD BUILD. skipWaiting() only
   runs once this whole waitUntil settles, so nothing activates, nothing claims the page and no
   reload fires until BOTH copies have landed. Measured against the shipped bundle over a local
   server with no latency at all: registration.update() took 57.7 SECONDS to resolve. Gray, 08/20:
   "I opened the app... and it still said next up. I had to manually refresh the page." He was not
   beating a broken update. He was beating a working one that takes a minute.
   One fetch, two keys, is the whole fix. */
self.addEventListener("install", e => {
  /* skipWaiting so a returning user gets the new build on the next open rather than the one after */
  e.waitUntil(caches.open(CACHE).then(c =>
    fetch("./index.html", { cache: "reload" }).then(res => {
      if (!res || !res.ok) throw new Error("precache: index.html " + (res && res.status));
      /* put() twice off ONE response — clone before the body is consumed by the first put */
      return c.put("./index.html", res.clone()).then(() => c.put("./", res));
    }).then(() => c.add("./app-09c17390d56789da.js")).then(() => c.add("./data-09c17390d56789da.js")).then(() => c.add(new Request("./app.webmanifest", { cache: "reload" })))
  ).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== "gca-lib-pixi-8.22.0" && k !== "gca-lib-three-0.128.0").map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* ⚠⚠ 08/20 — THE DOCUMENT IS NETWORK-FIRST WITH A 2.5s LEASH, AND EVERYTHING ELSE STAYS
   CACHE-FIRST. Gray: "I opened the app (have not opened it a few days) and it still said next up.
   I had to manually refresh the page."
   ⛔ THE UPDATE PATH WAS NOT BROKEN AND FIXING IT WAS NOT THE ANSWER. Reproduced against the
   shipped 4.5MB bundle on a local server with no latency: registration.update() resolved in
   57,570ms. The same worker, the same server, the same document with the animations killed:
   2,560ms. A tiny document: 935ms. The hero is a LIVING BEACH — gulls, dolphin, waves, sandpipers,
   the boat — so the renderer never goes idle, and the browser will not run a service-worker update
   on a main thread that never rests. The owner was not beating a broken update. He was beating one
   that needed a minute of a quiet phone it is never going to get.
   ⭐ So freshness stops depending on the worker updating at all. Online, a cold open asks the
   network for the document and shows the CURRENT build. Slow or offline, the cache answers after
   2.5s and the app opens instantly the way it always did — and the network copy still lands in the
   cache behind it, so the next open is current either way.
   ⚠ The 2.5s number is a leash, not a timeout: the fetch is never aborted. Whichever answers
   first wins the render; the other still fills the cache.
   ⚠ AND THE NAVIGATION IS THE ONLY REQUEST THAT CHANGES. The app is one document — there are no
   other assets to slow down — so cache-first still governs the manifest and the icons.
   (12/01: no longer. The manifest and the icons went network-first, see the note in the fetch handler.) */
/* ⛔⛔ 08/20 R17 — THE CLIENT CAN ASK FOR A FRESH DOCUMENT, AND THIS IS THE HALF THE LEASH COULD
   NOT DO. The navigation leash (see the note below) makes a cold open FAST by answering from cache
   after 2.5s — and on a phone it ALWAYS wins, because the document is 4.6MB and no mobile link
   delivers that in 2.5 seconds. So the open is instant and the open is STALE, every single time,
   which is exactly what Gray reported: "I still have to manually refresh the app every single time
   I open it to get your latest updates."
   ⚠ HIS MANUAL REFRESH WAS NOT BEATING THE CACHE, IT WAS READING IT. The background fetch from the
   first open lands the current document in the cache a few seconds later; his reload then hits the
   same leash, gets the same cache, and the cache is now current. The refresh was doing the job the
   page should have done itself.
   So the page asks. It probes a few-byte version.txt, and only when that differs does it send this
   message — one 4.6MB fetch, on update days only, never on an ordinary open. When both cache keys
   are written the worker tells every client, and the page decides whether to reload.
   ⚠ postMessage here goes to SAME-ORIGIN CLIENTS ONLY. It is the reply half of a message this
   worker's own page sent; nothing leaves the device and the cache-only guarantee is intact. */
self.addEventListener("message", e => {
  if (!e.data || e.data.gca !== "refresh") return;
  e.waitUntil(fetch("./index.html", { cache: "reload" }).then(res => {
    if (!res || !res.ok) return null;
    const copy = res.clone();
    /* both keys off ONE response, same reason as install: the installed icon opens "./" and an
       in-app reload asks for "./index.html". GCA-999: and the code file that document names, so
       the reload it is about to trigger finds the pair in the cache. */
    return res.clone().text().then(t => {
      const m = /app-[0-9a-f]{16}\.js/.exec(t), md = /data-[0-9a-f]{16}\.js/.exec(t);
      return caches.open(CACHE).then(c => c.put("./index.html", copy.clone()).then(() => c.put("./", copy))
        .then(() => m ? c.add("./" + m[0]).catch(() => {}) : null)
        .then(() => md ? c.add("./" + md[0]).catch(() => {}) : null)).then(() => true);
    });
  }).then(ok => {
    if (ok === null) return;
    return self.clients.matchAll().then(cs => cs.forEach(c => c.postMessage({ gca: "fresh" })));
  }).catch(() => {}));
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  /* Not ours: stay out of the way entirely rather than proxying somebody else's request. */
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  /* ⛔ THE VERSION PROBE IS NEVER CACHED, AND IF IT EVER IS, THE WHOLE FIX BELOW INVERTS. The
     generic branch at the bottom of this handler caches any same-origin GET it has to fetch. Let
     it touch version.txt once and every later probe answers from the cache with the build the
     phone already has, which reads as "always current" forever. Straight to the network.
     ⚠ A REGEX, NOT A STRING TEST, AND THE GATE IS WHY. gate_pwa scans the shipped worker for
     root-absolute path literals, because one "/icon-192.png" is a 404 on a project-page subpath and
     passes every test served from "/". It cannot tell a pathname test from an href, so it refused
     endsWith with a leading-slash literal, then refused split on a bare slash separator too - that
     separator matches its pattern just as well. A regex literal is not a quoted string, says the
     same thing, and is still correct under /<repo>/. Two rounds of the gate refusing this, both
     times fairly.
     ⛔ AND NO BACKTICKS IN THIS COMMENT, EVER. It lives inside the sw template literal, so a
     backtick here ends the worker source mid-sentence and build_pwa dies with a SyntaxError
     pointing at a word in an English sentence. That is CLAUDE.md §0 law 1, and it was earned again
     right here: the first draft quoted the two method names in backticks. */
  if (/\/version\.txt$/.test(url.pathname)) return;
  /* J25: the hero light library, named by its own version, kept across builds in its own cache (never cleared by a new build) */
  if (/(pixi|three)-[0-9.]+\.js$/.test(url.pathname)) {
    e.respondWith(caches.open(/three-/.test(url.pathname) ? "gca-lib-three-0.128.0" : "gca-lib-pixi-8.22.0").then(c => c.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
      if (res && res.ok && res.type === "basic") c.put(e.request, res.clone());
      return res;
    }))));
    return;
  }
  /* ⛔⛔ THE DECISION PAGES UNDER app/ ARE NOT THE APP AND THIS WORKER MUST NOT TOUCH THEM.
     flick-lab.html is a scratch A/B page that lives beside the app so it stays out of the site's
     page census. Left to the handler below it broke two ways at once, and both look like the page
     being broken rather than the worker doing its job:
     1 - THE GENERIC BRANCH MATCHES WITH ignoreSearch:true, so the three links -- ?d=fade,
         ?d=arrive, ?d=throw -- are ONE cache entry. Open any of them and the other two serve
         whichever was opened first. Three different questions, one answer.
     2 - AND A TAP FROM A CHAT APP IS A NAVIGATION, so the branch below answers it, and on a slow
         connection its 2500ms leash resolves with the cached app shell. The reader taps a link
         about card motion and gets the app, which is exactly what was reported.
     Straight to the network, same as the version probe above, and for the same reason.
     ⚠ A REGEX, NOT A STRING TEST, because gate_pwa refuses root-absolute path literals in this
     worker -- see the note above. And NO BACKTICKS in this comment: it lives inside the worker's
     own template literal, which is CLAUDE.md law 1 one layer down. */
  if (/flick-lab\.html$/.test(url.pathname)) return;
  /* GCA-999: the one-file download (app/offline.html) is a download, not the app. Never cached here. */
  if (/offline\.html$/.test(url.pathname)) return;
  /* 12/01 — THE MANIFEST AND THE ICONS ARE NETWORK-FIRST. Gray reinstalled the app on his Android phone and got the OLD
     logo, though the live manifest and all four icons were the new badge. The worker already controlling his visit
     answered app.webmanifest from its own cache (precached by the build he had), and the icons by the generic branch
     below, which matches with ignoreSearch, so icon-192.png?v=NEW was answered with the icon-192.png?v=OLD it kept.
     Chrome installs from whatever the page is handed, so it installed the old badge.
     So online, these few small files always come from the network (no-cache: the server is asked, the browser's own
     copy can only answer a 304), and the answer replaces the cached copy, kept under its name without the ?v= so there
     is one copy per file. Offline, or with no answer in 4 s, or a server error, the cached copy answers, so an offline
     launch and the offline install look exactly as before.
     A REGEX, NOT A STRING TEST, and NO BACKTICKS in this comment: both for the reasons given above. */
  if (/(app\.webmanifest|icon[\w-]*\.(png|svg))$/.test(url.pathname)) {
    const key = url.origin + url.pathname;
    const kept = () => caches.match(e.request, { ignoreSearch: true });
    if (self.navigator && self.navigator.onLine === false) { e.respondWith(kept().then(hit => hit || fetch(e.request))); return; }
    e.respondWith(new Promise(resolve => {
      let settled = false;
      const done = r => { if (!settled && r) { settled = true; resolve(r); } };
      const leash = setTimeout(() => { kept().then(done); }, 4000);
      fetch(e.request, { cache: "no-cache" }).then(res => {
        if (res && res.ok && res.type === "basic") {
          clearTimeout(leash);
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(key, copy));
          return done(res);
        }
        return kept().then(hit => { clearTimeout(leash); done(hit || res); });
      }).catch(() => kept().then(hit => { clearTimeout(leash); done(hit || Response.error()); }));
    }));
    return;
  }
  if (e.request.mode === "navigate") {
    e.respondWith(new Promise(resolve => {
      let settled = false;
      const done = r => { if (!settled && r) { settled = true; resolve(r); } };
      const leash = setTimeout(() => { caches.match("./index.html").then(done); }, 2500);
      fetch(e.request).then(res => {
        clearTimeout(leash);
        if (res && res.ok && res.type === "basic") {
          const copy = res.clone();
          /* both keys off ONE response: the installed icon opens "./", an in-app reload asks for
             "./index.html", and the fetch handler matches on the request URL */
          caches.open(CACHE).then(c => c.put("./index.html", copy.clone()).then(() => c.put("./", copy)));
        }
        done(res);
      }).catch(() => { clearTimeout(leash); caches.match("./index.html").then(hit => done(hit || Response.error())); });
    }));
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)
      .then(res => {
        if (res && res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match("./index.html")))
  );
});
