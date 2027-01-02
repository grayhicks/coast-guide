/* Coastal Eventures — offline shell. Cache-only: no analytics, no push, no
   background sync, no external origin. It precaches three same-origin files and serves them back,
   plus a version.txt probe it deliberately never caches (see the note in the fetch handler).
   Nothing here reports anything anywhere, which is a product guarantee, not an implementation
   detail — gate_pwa.js asserts it against this file. */
const CACHE = "gca-9957608bd3022afb";

 
self.addEventListener("install", e => {
  /* skipWaiting so a returning user gets the new build on the next open rather than the one after */
  e.waitUntil(caches.open(CACHE).then(c =>
    fetch("./index.html", { cache: "reload" }).then(res => {
      if (!res || !res.ok) throw new Error("precache: index.html " + (res && res.status));
      /* put() twice off ONE response — clone before the body is consumed by the first put */
      return c.put("./index.html", res.clone()).then(() => c.put("./", res));
    }).then(() => c.add("./app-9957608bd3022afb.js")).then(() => c.add("./data-9957608bd3022afb.js")).then(() => c.add(new Request("./app.webmanifest", { cache: "reload" })))
      /* the emblems and the card back's shield, saved for offline with the rest; one that fails never holds the build back (J142, R-981) */
      .then(() => Promise.all(["./emb-adventure-b0c1838d.webp","./emb-animals-c5eda292.webp","./emb-any-7481604e.webp","./emb-beach-6dad4baa.webp","./emb-boat-e67c4220.webp","./emb-deals-7e538585.webp","./emb-festival-a75cc2e6.webp","./emb-film-2cc3553f.webp","./emb-fireworks-4edb25de.webp","./emb-fishing-0e9fd70a.webp","./emb-flight-6242d68b.webp","./emb-food-91d1de07.webp","./emb-games-63cdb3c1.webp","./emb-heritage-b7ab605f.webp","./emb-holiday-f219bb26.webp","./emb-kids-0d2b09aa.webp","./emb-learn-bb02a10f.webp","./emb-market-933fe77c.webp","./emb-music-86d42b39.webp","./emb-night-cb56fffd.webp","./emb-painting-5a30817d.webp","./emb-parks-c537f2a8.webp","./emb-services-b8f4ad01.webp","./emb-shops-d3267e9d.webp","./emb-sports-fe915ac8.webp","./emb-theatre-7652203e.webp","./emb-water-4f3094d0.webp","./mark-eadb22be.webp"].map(f => c.add(f).catch(() => {}))))
  ).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== "gca-lib-pixi-8.22.0" && k !== "gca-lib-three-0.128.0").map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

 
 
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
  /* R-1030: app/offline.html is only a small page that sends an old link to the home page. Straight to the network, never the app. */
  if (/offline\.html$/.test(url.pathname)) return;
   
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
