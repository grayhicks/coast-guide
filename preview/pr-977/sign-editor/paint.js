/* the prop painter, from pack_paint.js */
window.hkPackPaint = (function hkPackPaint(root, pack, refs, phase, noPieces) {
  const NS = "http://www.w3.org/2000/svg";
  const PROPS = { plane: "ad-banner-plane", parasail: "ad-parasail", sign: "ad-pier-sign", cart: "ad-cooler-cart", beachday: "ad-beach-day", beachnight: "ad-beach-night", ship: "ad-night-ship" };
  const hex = h => { h = String(h).replace("#", ""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const rgbOf = s => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).map(Number); return p.length >= 3 && !(p.length > 3 && p[3] === 0) ? p.slice(0, 3) : null; };
  const toHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; } return [h, s, l]; };
  const toRgb = ([h, s, l]) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return "rgb(" + [r, g, b].map(v => Math.round((v + m) * 255)).join(",") + ")"; };
  /* a colour's family, or null when it is left as drawn: greys, pale faces and cream cloth keep the logo's seat clean */
  const family = ([h, s, l]) => { if (s < 0.14 && l > 0.3) return null; if (l > 0.84) return null; if (l < 0.3 && s < 0.5) return "dark";
    if (h >= 38 && h < 70) return (s < 0.6 && l > 0.62) ? null : "gold"; if (h >= 15 && h < 38) return l < 0.56 ? "brown" : "gold";
    if (h < 15 || h >= 340) return "red"; if (h < 170) return "green"; if (h < 200) return "teal"; if (h < 262) return "navy"; return "purple"; };
  /* law 54 (gate_flag_hues.js): nothing on a paid surface within dE 20 of a beach-flag colour. A shade that drifts close is
     pulled darker and calmer until it clears. */
  const lab = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, [R, G, B] = [f(r), f(g), f(b)];
    const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883, q = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    return [116 * q(y) - 16, 500 * (q(x) - q(y)), 200 * (q(y) - q(z))]; };
  const FLAGS = ["#008751", "#F4D33C", "#CE1126", "#662D91"].map(h => lab(hex(h)));
  const clear = hsl => { for (let i = 0; i < 12; i++) { const m = toRgb(hsl).slice(4, -1).split(",").map(Number), L = lab(m); if (FLAGS.every(F => Math.hypot(L[0] - F[0], L[1] - F[1], L[2] - F[2]) >= 20)) break; hsl = [hsl[0], hsl[1] * 0.9, hsl[2] * 0.93]; } return hsl; };
  const DEF = { navy: "p", teal: "p", green: "p", purple: "p", red: "s", gold: "s", brown: "dark", dark: "dark" };
  const out = { refs: {}, painted: {} }; refs = refs || {};
  const P = pack.pal || {};
  for (const key in PROPS) {
    const g = root.querySelector('[id$="_' + PROPS[key] + '"]'); if (!g) continue;
    const cfg = (pack.props && pack.props[key]) || {}; if (cfg.skip) continue;
    const map = Object.assign({}, DEF, pack.map || {}, cfg.map || {});
    const skip = e => e.closest(".hk_emb") || e.closest("[id$='turtle']") || e.closest("clipPath") || e.closest("mask") || e.closest("text");
    /* 12/22 (Main, on the first Seville set: "the dolphin turned pink and the fishing rods pink ... the lifeguard ladder and the
       patch under the cart turned orange. Those are not the sponsor's"). Three of the prop groups also hold scenery, so a part
       is painted only when its middle lies inside the prop itself: a frame measured out from the sign's face (or from the
       printed logo, in the app), in multiples of the face's own width and height [left, up, right, down]. Anything
       see-through (a shadow, a glow, a wash on the sand) is never painted. */
    const CORE = { beachnight: [0.32, 0.7, 0.32, 2.6], beachday: [0.42, 2.1, 0.8, 1.9], cart: [1.05, 2.9, 0.22, 1.02] }[key];   /* the cart's umbrella and handle reach a face-width to the left; the turtle sits beyond that */
    const anchor = (() => { const f = root.querySelector('[data-spface="' + key + '"]'); if (f) return f.getBoundingClientRect();
      const m = Array.from(g.querySelectorAll(".hk_emb")).map(e => e.getBoundingClientRect()).filter(r => r.width > 1); if (!m.length) return null;
      const L = Math.min(...m.map(r => r.left)), T = Math.min(...m.map(r => r.top)), R = Math.max(...m.map(r => r.right)), B = Math.max(...m.map(r => r.bottom)); return { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T }; })();
    /* where this prop may be painted, in screen pixels: its frame, or the whole group when the group holds nothing else */
    { const gr = g.getBoundingClientRect(); (out.areas = out.areas || {})[key] = (CORE && anchor) ? [anchor.left - CORE[0] * anchor.width, anchor.top - CORE[1] * anchor.height, anchor.right + CORE[2] * anchor.width, anchor.bottom + CORE[3] * anchor.height] : [gr.left, gr.top, gr.right, gr.bottom]; }
    /* the WHOLE part must lie inside the frame (12/22, spill_check.js: a rail whose middle was inside still painted a few
       pixels past it) */
    const inCore = e => { if (!CORE || !anchor) return true; const r = e.getBoundingClientRect(); if (r.width + r.height === 0) return true;
      return r.left >= anchor.left - CORE[0] * anchor.width - 1 && r.right <= anchor.right + CORE[2] * anchor.width + 1 && r.top >= anchor.top - CORE[1] * anchor.height - 1 && r.bottom <= anchor.bottom + CORE[3] * anchor.height + 1; };
    const solid = e => { for (let x = e; x && x !== g.parentNode; x = x.parentNode) { const s = getComputedStyle(x); if (+s.opacity < 0.9) return false; } const s = getComputedStyle(e); return !(+s.fillOpacity < 0.9 && s.stroke === "none"); };
    const els = Array.from(g.querySelectorAll("path,rect,circle,ellipse,polygon,polyline,line,use")).filter(e => !skip(e) && !e.closest("defs") && !e.closest(".hk_sp") && !e.closest(".hk_bd") && !(e.hasAttribute("data-spface") && e.getAttribute("data-spface") !== "funnel")   /* a sign face keeps its own colour; the smokestack is part of the ship and takes the ship's paint */ && inCore(e) && solid(e));
    /* every colour the prop paints: [element, attribute, stop or null, hsl] */
    const items = [], grads = new Map();
    const stopsOf = gr => { let x = gr, n = 0; while (x && !x.querySelector("stop") && n++ < 4) { const r = (x.getAttribute("href") || x.getAttribute("xlink:href") || "").replace("#", ""); x = r ? root.querySelector('[id="' + r + '"]') : null; } return x ? Array.from(x.querySelectorAll("stop")) : []; };
    for (const e of els) for (const a of ["fill", "stroke"]) {
      const cs = getComputedStyle(e)[a]; if (!cs || cs === "none") continue;
      const u = cs.match(/url\(["']?#([^"')]+)/);
      if (u) { if (/skin|glow|halo|lamp|wash|shade/i.test(u[1])) continue; const gr = root.querySelector('[id="' + u[1] + '"]'); if (!gr) continue;
        let cl = grads.get(u[1]); if (!cl) { cl = gr.cloneNode(true); cl.id = u[1] + "_sp_" + key; cl.setAttribute("class", "hk_emb_def"); if (!cl.querySelector("stop")) stopsOf(gr).forEach(s => cl.appendChild(s.cloneNode(true)));
          const src = stopsOf(gr); cl.removeAttribute("href"); cl.removeAttribute("xlink:href"); gr.parentNode.appendChild(cl); grads.set(u[1], cl);
          Array.from(cl.querySelectorAll("stop")).forEach((s, i) => { const c = rgbOf(getComputedStyle(src[i] || s).stopColor); if (c) items.push([s, "stop-color", toHsl(c)]); }); }
        e.style[a] = "url(#" + cl.id + ")"; }
      else { const c = rgbOf(cs); if (c) items.push([e, a, toHsl(c)]); } }
    /* the family averages by day; a part's lightness is the sponsor colour's, scaled by how light the part was drawn */
    const sum = {}; for (const it of items) { const f = family(it[2]); if (!f) continue; (sum[f] = sum[f] || [0, 0]); sum[f][0] += it[2][2]; sum[f][1]++; }
    out.refs[key] = {}; for (const f in sum) out.refs[key][f] = sum[f][0] / sum[f][1];
    const ref = Object.assign({}, out.refs[key], refs[key] || {});
    const nightOnly = /(^| )n( |$)/.test(g.getAttribute("class") || "") || phase === "night";
    let n = 0;
    for (const [e, a, c] of items) { const f = family(c); if (!f) continue; const slot = map[f]; if (!slot || slot === "keep") continue; const t = P[slot] || slot; if (!/^#/.test(t)) continue;
      const T = toHsl(hex(t)); let L = T[2] * (c[2] / Math.max(0.08, ref[f] || c[2]));
      if (nightOnly) L = Math.min(L, c[2] + 0.1);                 /* a night prop is never lit brighter than the drawing lit it */
      L = Math.max(0.05, Math.min(0.9, L));
      const S = T[1] * (0.55 + 0.45 * Math.min(1, c[1] / 0.45));
      e.style.setProperty(a === "stop-color" ? "stop-color" : a, toRgb(clear([T[0], Math.min(1, S), L]))); n++; }
    out.painted[key] = n;
    /* the personal pieces at this prop, in the prop's own group so they travel and sleep with it */
    let bb; try { bb = g.getBBox(); } catch (x) { bb = null; }
    for (const pc of (noPieces ? [] : pack.pieces || []).filter(q => q.at === key)) {   /* placements (R-886) carry the pieces themselves */ if (!bb || !pc.href) continue;
      const h = bb.height * (pc.h || 1), w = h * (pc.ar || 1), x = bb.x + bb.width * (pc.x || 0), y = bb.y + bb.height * (pc.y || 0);
      const grp = document.createElementNS(NS, "g"); grp.setAttribute("class", "hk_emb hk_sppiece" + (pc.phase === "night" ? " n" : pc.phase === "day" ? " d" : "")); grp.setAttribute("aria-hidden", "true");
      if (pc.glow && phase === "night") { const id = "hk_spglow_" + key + "_" + (pc.id || "p"); const rg = document.createElementNS(NS, "radialGradient"); rg.id = id;
        [[0, pc.glow, 0.85], [0.45, pc.glow, 0.35], [1, pc.glow, 0]].forEach(([o, c, op]) => { const s = document.createElementNS(NS, "stop"); s.setAttribute("offset", o); s.setAttribute("stop-color", c); s.setAttribute("stop-opacity", op); rg.appendChild(s); });
        grp.appendChild(rg); const ci = document.createElementNS(NS, "circle"); ci.setAttribute("cx", x + w * (pc.gx == null ? 0.5 : pc.gx)); ci.setAttribute("cy", y + h * (pc.gy == null ? 0.25 : pc.gy)); ci.setAttribute("r", h * (pc.gr || 0.7)); ci.setAttribute("fill", "url(#" + id + ")"); grp.appendChild(ci); }
      const im = document.createElementNS(NS, "image"); im.setAttribute("href", pc.href); im.setAttribute("x", x); im.setAttribute("y", y); im.setAttribute("width", w); im.setAttribute("height", h); im.setAttribute("preserveAspectRatio", "xMidYMid meet");
      if (phase === "night" && pc.dim) im.setAttribute("opacity", pc.dim);
      grp.appendChild(im); if (pc.behind) g.insertBefore(grp, g.firstChild); else g.appendChild(grp); }
  }
  return out;
});
