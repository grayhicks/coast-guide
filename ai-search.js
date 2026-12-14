 
(function () {
  var SEARCH_URL = "https://ce-search.coastaleventures.workers.dev/search";
  var F = window.__ceFilter;
  if (!F || !F.bar || !F.input) return;
  var scope = F.bar.getAttribute("data-scope");
  if (!scope || !window.JSON || !window.Promise) return;
  var input = F.input, count = F.count, seen = {}, inflight = null, n = 0;

  input.setAttribute("placeholder", "Search, or ask a question");
  input.setAttribute("maxlength", "200");

  function note(t) { if (count) count.textContent = t; }

  function ask(q) {
    var mine = ++n;
    if (inflight) { try { inflight.abort(); } catch (e) {} }
    if (seen[q]) { F.set(seen[q]); return; }
    var ctl = window.AbortController ? new AbortController() : null;
    inflight = ctl;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
    F.bar.setAttribute("aria-busy", "true");
    note("Looking for the best matches…");
    fetch(SEARCH_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ q: q, scope: scope }),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (mine !== n) return;
        if (!res.ok || !res.j || res.j.ok !== true || !Array.isArray(res.j.ids)) throw new Error("no answer");
        seen[q] = res.j.ids;
        F.set(res.j.ids);
      })
      .catch(function () {
        if (mine !== n) return;
        /* the fallback is the keyword search the page always had */
        F.set(null);
      })
      .then(function () {
        clearTimeout(timer);
        if (mine === n) { F.bar.removeAttribute("aria-busy"); inflight = null; }
      });
  }

  function questionOf() {
    var q = (input.value || "").replace(/\s+/g, " ").trim().slice(0, 200);
    /* one word is a keyword: the instant filter already answers it, free */
    return q.split(" ").length >= 2 && q.length >= 5 ? q : "";
  }

  F.bar.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = questionOf();
    if (q) ask(q);
  });

  /* a reload, or a shared link, that was showing an answer asks again (an identical question is cached for an hour) */
  if (F.wantAi) { var q0 = questionOf(); if (q0) ask(q0); }
})();
