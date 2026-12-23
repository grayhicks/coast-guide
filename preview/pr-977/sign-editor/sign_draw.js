/* THE ONE DRAWING OF A SPONSOR'S SIGN (R-886, Gray 12/22: "I'd need you to place the logos on the signs and I can make
   larger and smaller and all once fitted and centered perfectly you do the final edits").

   hkPlace() draws a business's logo pieces on one beach scene from PLACEMENT NUMBERS. The sign editor calls it on every
   touch; pack_paint.js calls the same function for the pitch sheets; J108 lifts it into the app. One function, so what Gray
   fitted on his phone is what every picture and the app draw.

   A placement, per business, phase (day | night) and board:
     { face: "#hex" | "",                       the sign's own colour ("" = as the scene draws it)
       border: { s, w, c } | null,              a border just inside the sign's own edge (R-887): s 1 one bold line, 2 a thick and a
                                                thin line, 3 a band at the edge with a line inside it; w its thickness
                                                (1 = as designed); c one of that business's own colours; c2, if set, the inner line's colour. null or missing = bare.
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
  /* "past the edge" is the sign's own edge, border or not. Gray's first save (12/22, Frisky's pier sign) fills the sign edge to
     edge, so the border lies UNDER the logo and a border never turns a fit of his red. ins is only for choosing how thick a
     border a sign can start with (make_borders.js). */
  function outside(p, piece, F, ins) { ins = ins || 0; return corners(p, piece, F).some(function (c) { return c[0] < F[0] + ins - 0.01 || c[0] > F[0] + F[2] - ins + 0.01 || c[1] < F[1] + ins - 0.01 || c[1] > F[1] + F[3] - ins + 0.01; }); }

  /* ---- THE BORDER (R-887, Gray 12/22: "giving it a nicer border may make it more appealing with the natural colors of that
     business"). It is the sign's own shape, drawn again just inside its edge, so it leans with the pier sign and notches with
     the plane's banner, and it sits right above the sign's face: posts, frames and the word Advertisement stay on top of it.
     Each style is a list of rings [from, to], measured inward from the edge in border units. */
  var RINGS = { 1: [[0.55, 1.6]], 2: [[0.5, 1.5], [2.0, 2.3]], 3: [[0, 1.35], [1.9, 2.2]] };
  var bunit = function (b, F) { return 0.034 * Math.min(F[2], F[3]) * (b.w || 1); };
  function inset(b, F) { if (!b || !RINGS[b.s]) return 0; var r = RINGS[b.s]; return r[r.length - 1][1] * bunit(b, F); }
  /* The day cart's sign face runs up under its lid and down behind its base, so a border drawn on the face lost its top (seen
     12/22). There the border is drawn round the part of the face that shows: this share of the face box. Gray, 12/22: "Still
     need the cooler wagon thing borders." */
  var FRAME = { day: { cart: [0.012, 0.115, 0.976, 0.815] } };
  function drawBorder(root, key, face, par, F, b, opt) {
    Array.prototype.forEach.call(root.querySelectorAll('.hk_bd[data-bd="' + key + '"]'), function (e) { e.remove(); });
    if (!face || !b || !RINGS[b.s] || !b.c) return;
    var fr = (FRAME[opt.phase || "day"] || {})[key], host = face.parentNode, after = face.nextSibling;
    if (fr) { face = el("rect", { x: r4(F[0] + fr[0] * F[2]), y: r4(F[1] + fr[1] * F[3]), width: r4(fr[2] * F[2]), height: r4(fr[3] * F[3]), rx: r4(0.02 * F[2]) }); host.insertBefore(face, after); }   /* the day cart's face shares its sign's units; the border goes right above the face, under the cart's own rule and the logo */
    var mp = par.getCTM(), mf = face.getCTM(); if (fr) face.remove(); if (!mp || !mf) return;
    var u = bunit(b, F) * Math.sqrt(Math.abs((mp.a * mp.d - mp.b * mp.c) / ((mf.a * mf.d - mf.b * mf.c) || 1)));   /* a border unit in the face's own units */
    /* at night a dark border colour dims with the sign; a bright one (a light teal, a cream) is a lit line and keeps most of its light */
    var nightOf = function (c) { return opt.phase === "night" ? mix(c, NIGHT, lum(c) > 0.6 ? 0.12 : 0.42) : c; }, id = "hk_bdm_" + key + "_" + (opt.phase || "d");
    var copy = function (fill, stroke, sw) { var c = face.cloneNode(false); c.removeAttribute("data-spface"); c.removeAttribute("id"); c.removeAttribute("stroke"); c.removeAttribute("stroke-width");
      c.style.fill = fill; c.style.stroke = stroke; c.style.strokeWidth = sw; c.style.strokeLinejoin = "miter"; c.style.strokeDasharray = "none"; c.style.opacity = 1; c.style.filter = "none"; return c; };
    /* one mask per ring, so the inner line can take a second colour (c2: Frisky's night signs, bright teal with a lighter teal line) */
    var g = el("g", { "class": "hk_bd", "data-bd": key, "pointer-events": "none", "aria-hidden": "true" });
    RINGS[b.s].forEach(function (r, i) { var m = el("mask", { id: id + "_" + i, maskUnits: "userSpaceOnUse", x: -2000, y: -2000, width: 4000, height: 4000 });
      m.appendChild(copy("none", "#fff", 2 * r[1] * u)); if (r[0] > 0) m.appendChild(copy("none", "#000", 2 * r[0] * u));
      var inner = el("g", { mask: "url(#" + id + "_" + i + ")" }); inner.appendChild(copy(nightOf(i > 0 && b.c2 ? b.c2 : b.c), "none", 0)); g.appendChild(m); g.appendChild(inner); });
    host.insertBefore(g, after);
  }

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
    drawBorder(root, key, face, par, F, sold ? place.border : null, opt);
    if (!sold) return par;
    place.pieces.forEach(function (p, i) {
      var piece = lib[p.id]; if (!piece || (p.hide && !(opt.edit && opt.sel === p.id))) return;   /* a hidden piece is drawn only once he picks it in the list: its ghost used to lie over the words (12/22) */
      var w = p.w * F[2], h = w / piece.ar * (p.sy || 1), cx = F[0] + p.x * F[2], cy = F[1] + p.y * F[3];
      var g = el("g", { "class": "hk_sp" + (opt.sel === p.id ? " hk_spsel" : ""), "data-piece": p.id, "data-i": i,
        transform: "translate(" + r4(cx) + " " + r4(cy) + ") rotate(" + (p.rot || 0) + ") skewX(" + (p.lean || 0) + ")" });
      if (p.hide) { g.setAttribute("opacity", "0.22"); if (opt.sel !== p.id) g.setAttribute("pointer-events", "none"); }   /* a hidden piece's ghost never takes the finger from the piece he can see; he picks it from the list */
      var href = versionFor(piece, p, faceLum), dim = opt.phase !== "night" ? "" : (faceLum != null && faceLum < 0.5 ? "filter:brightness(.97)" : "filter:brightness(.82) saturate(.92)");   /* at night a pale sign and its logo dim together; light lettering on a DARK sign is what the lamps light, so it stays bright (Gray, 12/22: Frisky's night signs looked grey) */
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
  /* ---- DAY AND NIGHT SHARE ONE LAYOUT (R-888, Gray 12/22: "the day save should be the same for night as far as location of
     stuff goes"). The pier sign, the cart and the beach board (the lifeguard stand by day, the beach sign by night) are pairs:
     every piece's place, size, stretch, tilt, lean, bend, order and shown-or-hidden is the same on both. The sign's colour, its
     border and the light or dark version of a piece stay each sign's own. The pier sign and the cart take the same numbers.
     The two beach boards are different shapes, so the layout is carried across at one scale that fits (nothing past the edge).
     The plane, the parasail, the ship and its funnel have no other half. */
  var TWIN = { sign: "sign", cart: "cart", beachday: "beachnight" }, TWINB = { sign: "sign", cart: "cart", beachnight: "beachday" };
  function twinOf(ph, key) { return ph === "day" ? (TWIN[key] ? ["night", TWIN[key]] : null) : (TWINB[key] ? ["day", TWINB[key]] : null); }
  function carry(p, Fd, Fn, toNight, fit) { var q = { id: p.id, x: p.x, y: p.y, w: p.w, sy: p.sy == null ? 1 : p.sy, rot: p.rot || 0, lean: p.lean || 0, bend: p.bend || 0 };
    if (fit) { var k = Math.min(Fn[2] / Fd[2], Fn[3] / Fd[3]), ax = toNight ? Fd[2] * k / Fn[2] : Fn[2] / (k * Fd[2]), ay = toNight ? Fd[3] * k / Fn[3] : Fn[3] / (k * Fd[3]);
      q.x = r4(0.5 + (p.x - 0.5) * ax); q.y = r4(0.5 + (p.y - 0.5) * ay); q.w = r4(p.w * ax); }
    if (p.hide) q.hide = true; return q; }
  /* the other half's pieces, laid out as src is. A piece of the other half that already matches is left exactly as it is, so
     going day, night, day never shifts a number by a rounding. */
  function layoutTo(src, dst, Fd, Fn, toNight, dayKey) { var fit = dayKey === "beachday", own = {}; ((dst && dst.pieces) || []).forEach(function (e) { own[e.id] = e; });
    var num = function (o) { return JSON.stringify([o.x, o.y, o.w, o.sy == null ? 1 : o.sy, o.rot || 0, o.lean || 0, o.bend || 0, !!o.hide]); };
    return src.pieces.map(function (p) { var e = own[p.id], q = carry(p, Fd, Fn, toNight, fit);
      if (e && (num(e) === num(q) || num(carry(e, Fd, Fn, !toNight, fit)) === num(p))) { q = JSON.parse(JSON.stringify(e)); if (p.hide) q.hide = true; else delete q.hide; return q; }
      if (e && (e.alt === true || e.alt === false)) q.alt = e.alt; return q; }); }
  /* one business, both phases: after board (ph, key) changed, its other half follows. boards: boards.json. Returns true if it changed. */
  function syncTwin(biz, boards, ph, key) { var t = twinOf(ph, key); if (!t || !biz[ph] || !biz[ph][key] || !biz[t[0]] || !biz[t[0]][t[1]]) return false;
    var dk = ph === "day" ? key : t[1], nk = ph === "day" ? t[1] : key, Fd = boards.day[dk] && boards.day[dk].face, Fn = boards.night[nk] && boards.night[nk].face; if (!Fd || !Fn) return false;
    var dst = biz[t[0]][t[1]], was = JSON.stringify(dst.pieces); dst.pieces = layoutTo(biz[ph][key], dst, Fd, Fn, ph === "day", dk); return JSON.stringify(dst.pieces) !== was; }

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
  function fitOne(p, piece, F, share) { share = share || 0.85; var q = Object.assign({}, p, { x: 0.5, y: 0.5 }), c = corners(q, piece, F), xs = c.map(function (v) { return v[0]; }), ys = c.map(function (v) { return v[1]; });
    var s = Math.min(share * F[2] / (Math.max.apply(null, xs) - Math.min.apply(null, xs)), share * F[3] / (Math.max.apply(null, ys) - Math.min.apply(null, ys))); q.w = r4(p.w * s); return q; }

  /* ---- THE PACKED SAVE (12/22, Main: a business with every board touched made a 13,071-character link; the limit is 7,600).
     One line of text that a link carries as it is: only letters, digits and - _ . ! ~ * ' ( ), none of which a link has to
     escape. Shape:   v5  then, per business  *<code>  then, per board  !<d|n><board letter>(<face hex or 0>)[~<border>]  then, per piece in
     drawing order  '<piece number>.<x>.<y>.<w>[.<sy>[.<rot>[.<lean>[.<bend>[.<flags>]]]]]   (x, y, w in ten-thousandths, sy in
     thousandths, rot and bend in tenths; trailing values still at 1, 0, 0, 0, 0 are left off; flags 1 hidden, 2 other version,
     4 own version)  or  '<piece number>_  for a piece still exactly where it started. A board in a save replaces that board whole. */
  var BIZ = { "frisky-boat-tours": "fm", "seville-quarter": "sq", "bongos-fun-center": "bf", "bamboo-willies": "bw", "perfect-plain": "pp" };
  var BRD = { plane: "p", parasail: "a", sign: "g", cart: "c", beachday: "l", beachnight: "b", ship: "h", funnel: "f" };
  var inv = function (o) { var r = {}; for (var k in o) r[o[k]] = k; return r; };
  function packBoard(slug, ph, key, b, def, pieces) {
    var ids = pieces[slug].map(function (e) { return e.id; }), dp = {}; (def && def.pieces || []).forEach(function (p) { dp[p.id] = JSON.stringify(p); });
    var s = "!" + ph.charAt(0) + BRD[key] + "(" + (b.face ? String(b.face).replace("#", "") : "0") + ")";
    /* the border, only when it is not the one the sign started with:  ~0  none, or  ~<style>.<thickness in tenths>.<colour hex> */
    var bd = b.border && b.border.s ? b.border : null, db = def && def.border && def.border.s ? def.border : null;
    if (JSON.stringify(bd && [bd.s, Math.round((bd.w || 1) * 10), bd.c, bd.c2 || ""]) !== JSON.stringify(db && [db.s, Math.round((db.w || 1) * 10), db.c, db.c2 || ""])) s += bd ? "~" + bd.s + "." + Math.round((bd.w || 1) * 10) + "." + String(bd.c).replace("#", "") + (bd.c2 ? "." + String(bd.c2).replace("#", "") : "") : "~0";
    b.pieces.forEach(function (p) { var n = ids.indexOf(p.id).toString(36); if (dp[p.id] === JSON.stringify(p)) { s += "'" + n + "_"; return; }
      var f = (p.hide ? 1 : 0) + (p.alt === true ? 2 : 0) + (p.alt === false ? 4 : 0), v = [Math.round(p.x * 1e4), Math.round(p.y * 1e4), Math.round(p.w * 1e4), Math.round((p.sy == null ? 1 : p.sy) * 1e4), Math.round((p.rot || 0) * 10), Math.round(p.lean || 0), Math.round((p.bend || 0) * 10), f], d = [null, null, null, 10000, 0, 0, 0, 0];
      while (v.length > 3 && v[v.length - 1] === d[v.length - 1]) v.pop(); s += "'" + n + "." + v.join("."); });
    return s; }
  /* boards: [[slug, ph, key], ...] -> the packed line */
  /* VERSIONS. A save marks an untouched piece as "still where it started", so it can only be read against the starting fits
     it was made on. v2: defaults_v2.json (every save up to 12/22 22:49). v3: defaults_v3.json (R-889: four businesses and the
     smokestack refitted). v4: defaults.json (12/23: canopies and hulls fitted inside the shapes as drawn). A new set of starting fits means a new version number here and a kept copy of the old file. */
  var FUN_V2 = [149.3, 99.2, 12.4, 8], FUN_V3 = [148.5, 98, 14.1, 9.6];   /* the smokestack emblem was placed in a small round box; now in the whole smokestack */
  var VERSION = "v5";   /* v5, 12/23: word pieces cut from one logo kept at the logo's proportions (Seville's stacked signs, Perfect Plain, Bongo's banner) */
  function funnelToV3(b) { b.pieces.forEach(function (p) { p.x = r4((FUN_V2[0] + p.x * FUN_V2[2] - FUN_V3[0]) / FUN_V3[2]); p.y = r4((FUN_V2[1] + p.y * FUN_V2[3] - FUN_V3[1]) / FUN_V3[3]); p.w = r4(p.w * FUN_V2[2] / FUN_V3[2]); }); return b; }
  function pack(boards, work, defaults, pieces) { var out = VERSION, last = null;
    boards.forEach(function (q) { if (q[0] !== last) { out += "*" + BIZ[q[0]]; last = q[0]; } out += packBoard(q[0], q[1], q[2], work[q[0]][q[1]][q[2]], defaults[q[0]] && defaults[q[0]][q[1]] && defaults[q[0]][q[1]][q[2]], pieces); }); return out; }
  /* the packed line -> { slug: { day|night: { board: { face, pieces } } } }, the same shape the first saves had */
  function unpack(text, defaults, pieces, olds) { text = String(text).trim(); var ver = text.slice(0, 2); if (!/^v[2-9]$/.test(ver)) throw new Error("not a packed sign save");
    /* olds: { v2: defaults_v2.json, v3: defaults_v3.json, v4: ... }, the starting fits each older version was made on (or the v2 fits alone, as first written) */
    if (olds && !olds.v2 && !olds.v3 && !olds.v4) olds = { v2: olds };
    if (ver !== VERSION) { if (!olds || !olds[ver]) throw new Error("a " + ver + " save needs the " + ver + " starting fits (defaults_" + ver + ".json)"); defaults = olds[ver]; } var BZ = inv(BIZ), BD = inv(BRD), out = {};
    text.slice(2).split("*").filter(Boolean).forEach(function (bz) { var parts = bz.split("!"), slug = BZ[parts[0]]; if (!slug) throw new Error("unknown business " + parts[0]); var ids = pieces[slug].map(function (e) { return e.id; });
      parts.slice(1).forEach(function (bs) { var ph = bs.charAt(0) === "n" ? "night" : "day", key = BD[bs.charAt(1)], m = bs.match(/^..\(([0-9a-fA-F]+)\)(?:~([0-9a-fA-F.]+))?(.*)$/); if (!key || !m) throw new Error("bad board " + bs.slice(0, 12));
        var dB = defaults[slug] && defaults[slug][ph] && defaults[slug][ph][key] || {}, def = {}; (dB.pieces || []).forEach(function (p) { def[p.id] = p; });
        var b = { face: m[1] === "0" ? "" : "#" + m[1], pieces: [] };
        /* no border written = the border the sign started with (so every save from before borders still reads) */
        if (m[2] == null) { if (dB.border) b.border = JSON.parse(JSON.stringify(dB.border)); }
        else if (m[2] === "0") b.border = null;
        else { var bv = m[2].split("."); b.border = { s: +bv[0], w: (+bv[1] || 10) / 10, c: "#" + bv[2] }; if (bv[3]) b.border.c2 = "#" + bv[3]; }
        m[3].split("'").filter(Boolean).forEach(function (ps) { if (ps.slice(-1) === "_") { var id0 = ids[parseInt(ps.slice(0, -1), 36)]; b.pieces.push(JSON.parse(JSON.stringify(def[id0]))); return; }
          var v = ps.split("."), id = ids[parseInt(v[0], 36)], n = v.slice(1).map(Number), f = n[7] || 0, p = { id: id, x: n[0] / 1e4, y: n[1] / 1e4, w: n[2] / 1e4, sy: n[3] == null ? 1 : n[3] / 1e4, rot: (n[4] || 0) / 10, lean: n[5] || 0, bend: (n[6] || 0) / 10 };
          if (f & 1) p.hide = true; if (f & 2) p.alt = true; if (f & 4) p.alt = false; b.pieces.push(p); });
        if (ver === "v2" && key === "funnel") funnelToV3(b);
        ((out[slug] = out[slug] || {})[ph] = out[slug][ph] || {})[key] = b; }); });
    return out; }

  G.hkPlace = hkPlace; G.hkDrawBoard = drawBoard; G.hkSign = { fitRow: fitRow, fitStack: fitStack, fitOne: fitOne, corners: corners, outside: outside, inset: inset, twinOf: twinOf, layoutTo: layoutTo, syncTwin: syncTwin, funnelToV3: funnelToV3, lum: lum, pack: pack, unpack: unpack, VERSION: VERSION };
})(typeof window !== "undefined" ? window : globalThis);
