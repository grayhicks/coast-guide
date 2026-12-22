/* THE ONE DRAWING OF A SPONSOR'S SIGN (R-886, Gray 12/22: "I'd need you to place the logos on the signs and I can make
   larger and smaller and all once fitted and centered perfectly you do the final edits").

   hkPlace() draws a business's logo pieces on one beach scene from PLACEMENT NUMBERS. The sign editor calls it on every
   touch; pack_paint.js calls the same function for the pitch sheets; J108 lifts it into the app. One function, so what Gray
   fitted on his phone is what every picture and the app draw.

   A placement, per business, phase (day | night) and board:
     { face: "#hex" | "",                       the sign's own colour ("" = as the scene draws it)
       pieces: [ { id, x, y, w, sy, rot, lean, bend, hide, alt } ] }      drawn in this order, last on top
   x, y   the piece's centre, as a fraction of the sign's face (0.5, 0.5 is the middle)
   w      its width as a fraction of the face's width; its height follows its own shape, times sy (1 = not stretched)
   rot    tilt in degrees; lean  a sideways slant in degrees; bend  -1..1, an arc for the canopy and the banner
   hide   kept but not drawn; alt  true = the piece's other version (light for a dark sign, dark for a pale one)
   Every number is in the board's own units, so the pier sign's lean, the cart's size and a phone's width never change it. */
(function (G) {
  var NS = "http://www.w3.org/2000/svg";
  var el = function (t, a) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); return e; };
  var hex = function (h) { h = String(h).replace("#", ""); return [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); };
  var lum = function (h) { var c = hex(h); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; };
  var mix = function (a, b, t) { a = hex(a); b = hex(b); return "rgb(" + a.map(function (v, i) { return Math.round(v * (1 - t) + b[i] * t); }).join(",") + ")"; };
  var NIGHT = "#0d1b2a";
  var r4 = function (v) { return Math.round(v * 10000) / 10000; };

  /* which version of a piece a sign's colour calls for: a light piece on a dark sign, a dark one on a pale sign */
  function versionFor(piece, p, faceLum) {
    if (!piece.alt) return piece.href;
    var useAlt = p.alt === true || p.alt === false ? p.alt : (faceLum == null ? false : (faceLum < 0.5 ? piece.tone === "dark" : piece.tone === "light"));
    return useAlt ? piece.altHref : piece.href;
  }
  /* the four corners of a piece in the board's own units (for the past-the-edge check and Fit) */
  function corners(p, piece, F) {
    var w = p.w * F[2], h = w / piece.ar * (p.sy || 1), cx = F[0] + p.x * F[2], cy = F[1] + p.y * F[3];
    var a = (p.rot || 0) * Math.PI / 180, t = Math.tan((p.lean || 0) * Math.PI / 180), bend = Math.abs(p.bend || 0) * h * 0.5;
    return [[-w / 2, -h / 2 - bend], [w / 2, -h / 2 - bend], [w / 2, h / 2 + bend], [-w / 2, h / 2 + bend]].map(function (q) {
      var x = q[0] + t * q[1], y = q[1]; return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]; });
  }
  function outside(p, piece, F) { return corners(p, piece, F).some(function (c) { return c[0] < F[0] - 0.01 || c[0] > F[0] + F[2] + 0.01 || c[1] < F[1] - 0.01 || c[1] > F[1] + F[3] + 0.01; }); }

  /* draw one board. root: the scene's svg; key: the board; F: its face box [x, y, w, h] in its own units;
     place: { face, pieces }; lib: { id: { href, altHref, ar, tone } }; opt: { phase, edit, sel } */
  function drawBoard(root, key, F, place, lib, opt) {
    opt = opt || {};
    var par = root.querySelector('[data-spboard="' + key + '"]'); if (!par || !F) return null;
    Array.prototype.forEach.call(par.querySelectorAll(".hk_sp"), function (e) { e.remove(); });
    var sold = place && place.pieces && place.pieces.length;
    Array.prototype.forEach.call(root.querySelectorAll('[data-sphouse="' + key + '"]'), function (e) { e.style.display = sold ? "none" : ""; });
    var face = root.querySelector('[data-spface="' + key + '"]'), faceLum = null;
    if (face) { if (face.__fill == null) face.__fill = face.style.fill || "";
      if (place && place.face) { face.style.fill = opt.phase === "night" ? mix(place.face, NIGHT, 0.42) : place.face; faceLum = lum(place.face) * (opt.phase === "night" ? 0.6 : 1); }
      else { face.style.fill = face.__fill; var c = (getComputedStyle(face).fill.match(/\d+/g) || []).map(Number); faceLum = c.length >= 3 ? (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255 : (opt.phase === "night" ? 0.3 : 0.85); } }
    if (!sold) return par;
    place.pieces.forEach(function (p, i) {
      var piece = lib[p.id]; if (!piece || (p.hide && !opt.edit)) return;
      var w = p.w * F[2], h = w / piece.ar * (p.sy || 1), cx = F[0] + p.x * F[2], cy = F[1] + p.y * F[3];
      var g = el("g", { "class": "hk_sp" + (opt.sel === p.id ? " hk_spsel" : ""), "data-piece": p.id, "data-i": i,
        transform: "translate(" + r4(cx) + " " + r4(cy) + ") rotate(" + (p.rot || 0) + ") skewX(" + (p.lean || 0) + ")" });
      if (p.hide) g.setAttribute("opacity", "0.22");
      var href = versionFor(piece, p, faceLum), dim = opt.phase === "night" ? "filter:brightness(.82) saturate(.92)" : "";
      if (!p.bend) g.appendChild(el("image", { href: href, x: r4(-w / 2), y: r4(-h / 2), width: r4(w), height: r4(h), preserveAspectRatio: "none", style: dim }));
      else { /* an arc: the piece in upright strips, each riding a curve, so lettering follows the canopy or the banner's wave */
        var N = 18, sw = w / N, amp = p.bend * h * 0.5;
        for (var k = 0; k < N; k++) { var u = (k + 0.5) / N * 2 - 1, dy = -amp * (1 - u * u), slope = Math.atan2(amp * 2 * u * 2 / N, sw) * 180 / Math.PI;
          var s = el("svg", { x: r4(-w / 2 + k * sw - 0.02 * sw), y: r4(-h / 2 + dy), width: r4(sw * 1.04), height: r4(h), viewBox: r4(k * 100 * piece.ar / N) + " 0 " + r4(100 * piece.ar / N) + " 100", preserveAspectRatio: "none", overflow: "hidden" });
          s.appendChild(el("image", { href: href, x: 0, y: 0, width: r4(100 * piece.ar), height: 100, preserveAspectRatio: "none", style: dim }));
          var sg = el("g", { transform: "rotate(" + r4(slope) + " " + r4(-w / 2 + (k + 0.5) * sw) + " " + r4(dy) + ")" }); sg.appendChild(s); g.appendChild(sg); } }
      if (opt.edit) { var out = outside(p, piece, F), bh = Math.abs(p.bend || 0) * h * 0.5;
        g.appendChild(el("rect", { "class": "hk_spbox", x: r4(-w / 2), y: r4(-h / 2 - bh), width: r4(w), height: r4(h + 2 * bh), fill: "rgba(0,0,0,0)", stroke: out ? "#ff2d2d" : (opt.sel === p.id ? "#ffd400" : "none"), "stroke-width": out ? 2.4 : 1.6, "vector-effect": "non-scaling-stroke", "stroke-dasharray": out ? "none" : "5 4" })); }
      par.appendChild(g);
    });
    return par;
  }
  /* a whole scene for one business: every board this phase has */
  function hkPlace(root, boards, placement, lib, opt) {
    var n = 0; for (var key in boards) { if (key.charAt(0) === "_") continue; var F = boards[key].face || boards[key].box; if (drawBoard(root, key, F, placement && placement[key], lib, opt)) n++; } return n; }

  /* ---- first placements: pieces set side by side or stacked, fitted to a share of the face ---- */
  function fitRow(ids, lib, F, region, gap) { region = region || [0.06, 0.08, 0.88, 0.84]; gap = gap == null ? 0.03 : gap;
    var RW = region[2] * F[2], RH = region[3] * F[3], G = gap * F[2] * (ids.length - 1), sum = ids.reduce(function (a, id) { return a + lib[id].ar; }, 0);
    var h = Math.min(RH, (RW - G) / sum), total = h * sum + G, x = F[0] + region[0] * F[2] + (RW - total) / 2, cy = region[1] + region[3] / 2;
    return ids.map(function (id) { var w = h * lib[id].ar, o = { id: id, x: r4((x + w / 2 - F[0]) / F[2]), y: r4(cy), w: r4(w / F[2]), sy: 1, rot: 0, lean: 0, bend: 0 }; x += w + gap * F[2]; return o; }); }
  function fitStack(ids, lib, F, region, gap) { region = region || [0.06, 0.08, 0.88, 0.84]; gap = gap == null ? 0.04 : gap;
    var RW = region[2] * F[2], RH = region[3] * F[3], G = gap * F[3] * (ids.length - 1), hs = ids.map(function (id) { return 1 / lib[id].ar; }), sum = hs.reduce(function (a, b) { return a + b; }, 0);
    var w = Math.min(RW, (RH - G) / sum), total = w * sum + G, y = F[1] + region[1] * F[3] + (RH - total) / 2, cx = region[0] + region[2] / 2;
    return ids.map(function (id, i) { var h = w * hs[i], o = { id: id, x: r4(cx), y: r4((y + h / 2 - F[1]) / F[3]), w: r4(w / F[2]), sy: 1, rot: 0, lean: 0, bend: 0 }; y += h + gap * F[3]; return o; }); }
  /* Fit: the piece as large as the face holds at 85%, centred, keeping its tilt and stretch */
  function fitOne(p, piece, F) { var q = Object.assign({}, p, { x: 0.5, y: 0.5 }), c = corners(q, piece, F), xs = c.map(function (v) { return v[0]; }), ys = c.map(function (v) { return v[1]; });
    var s = Math.min(0.85 * F[2] / (Math.max.apply(null, xs) - Math.min.apply(null, xs)), 0.85 * F[3] / (Math.max.apply(null, ys) - Math.min.apply(null, ys))); q.w = r4(p.w * s); return q; }

  G.hkPlace = hkPlace; G.hkDrawBoard = drawBoard; G.hkSign = { fitRow: fitRow, fitStack: fitStack, fitOne: fitOne, corners: corners, outside: outside, lum: lum };
})(typeof window !== "undefined" ? window : globalThis);
