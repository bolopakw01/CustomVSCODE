/* Chalkflow Geometry — Originkit (Vanilla JS port for Antigravity IDE empty editor) */
(function () {
  "use strict";

  const TW = 1500;
  const TH = 1000;
  const CELL = 4;

  const ADV = {
    seed: 7,
    textSize: 11,
    density: 100,
    sketchCount: 100,
    dotCount: 300,
    gap: 3,
    tilt: 10,
    slant: 8,
    wobble: 4,
    hatchSpacing: 3,
    driftRate: 2,
    spawnMs: 250,
    fadeMs: 400,
    blankMs: 300,
    writeMinMs: 1200,
    writeMaxMs: 2000,
    settleMs: 600,
    flashColor: "rgba(184, 242, 90, 0.78)",
    inkOpacity: 100,
    hoverRadius: 15,
    hoverPush: 12,
    hoverInMs: 300,
    hoverOutMs: 600,
    pressBoost: 200,
    grain: 0,
    vignette: 22,
    hover: 100,
  };

  const PROPS = {
    speed: 42,
    direction: 127,
    scale: 145,
    ink: "rgba(218, 224, 214, 0.17)",
    rewrites: 18,
    stroke: 2.2,
  };

  function arc(cx, cy, rx, ry, a0, a1, step) {
    const st = step || 15;
    const out = [];
    const span = a1 - a0;
    const n = Math.max(2, Math.ceil(Math.abs(span) / st));
    for (let i = 0; i <= n; i++) {
      const a = ((a0 + (span * i) / n) * Math.PI) / 180;
      out.push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
    }
    return out;
  }

  function ell(cx, cy, rx, ry) {
    return arc(cx, cy, rx, ry, 0, 360);
  }

  function P() {
    return Array.prototype.slice.call(arguments);
  }

  function bounds(s) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < s.length; i++) {
      const st = s[i];
      for (let q = 0; q < st.length; q += 2) {
        if (st[q] < x0) x0 = st[q];
        if (st[q] > x1) x1 = st[q];
        if (st[q + 1] < y0) y0 = st[q + 1];
        if (st[q + 1] > y1) y1 = st[q + 1];
      }
    }
    if (!isFinite(x0)) return { x0: 0, y0: 0, x1: 0, y1: 0 };
    return { x0: x0, y0: y0, x1: x1, y1: y1 };
  }

  function shift(s, dx, dy) {
    for (let i = 0; i < s.length; i++) {
      const st = s[i];
      for (let q = 0; q < st.length; q += 2) {
        st[q] += dx;
        st[q + 1] += dy;
      }
    }
  }

  function hatch(poly, deg, gap) {
    const a = (deg * Math.PI) / 180;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const n = poly.length / 2;
    const U = [];
    const V = [];
    let vmin = Infinity, vmax = -Infinity;
    for (let k = 0; k < n; k++) {
      const x = poly[k * 2];
      const y = poly[k * 2 + 1];
      U.push(x * ca + y * sa);
      const v = -x * sa + y * ca;
      V.push(v);
      if (v < vmin) vmin = v;
      if (v > vmax) vmax = v;
    }
    const out = [];
    if (!(gap > 0)) return out;
    let flip = false;
    for (let v = vmin + gap * 0.5; v < vmax; v += gap) {
      const xs = [];
      for (let k = 0; k < n; k++) {
        const k2 = (k + 1) % n;
        const v1 = V[k], v2 = V[k2];
        if ((v1 <= v && v2 > v) || (v2 <= v && v1 > v)) {
          const t = (v - v1) / (v2 - v1);
          xs.push(U[k] + t * (U[k2] - U[k]));
        }
      }
      xs.sort(function (p, q) { return p - q; });
      for (let m = 0; m + 1 < xs.length; m += 2) {
        let u1 = xs[m], u2 = xs[m + 1];
        if (flip) { const tmp = u1; u1 = u2; u2 = tmp; }
        out.push([u1 * ca - v * sa, u1 * sa + v * ca, u2 * ca - v * sa, u2 * sa + v * ca]);
      }
      flip = !flip;
    }
    return out;
  }

  function g(w) {
    return { w: w, s: Array.prototype.slice.call(arguments, 1) };
  }

  const lemniscate = [];
  for (let k = 0; k <= 32; k++) {
    const t = (k / 32) * Math.PI * 2;
    const d = 1 + Math.sin(t) * Math.sin(t);
    lemniscate.push(0.4 + (0.38 * Math.cos(t)) / d, 0.7 + (0.38 * Math.sin(t) * Math.cos(t)) / d);
  }

  const G = {
    "0": g(0.6, ell(0.3, 0.5, 0.29, 0.5)),
    "1": g(0.4, P(0.05, 0.25, 0.28, 0, 0.28, 1)),
    "2": g(0.6, arc(0.29, 0.29, 0.27, 0.27, 200, 385).concat([0, 1, 0.6, 1])),
    "3": g(0.58, arc(0.27, 0.25, 0.26, 0.24, 205, 450).concat(arc(0.27, 0.72, 0.3, 0.27, 270, 520))),
    "4": g(0.62, P(0.45, 1, 0.45, 0, 0, 0.68, 0.62, 0.68)),
    "5": g(0.58, [0.52, 0, 0.1, 0, 0.06, 0.46].concat(arc(0.28, 0.69, 0.28, 0.31, 215, 515))),
    "6": g(0.6, P(0.48, 0.02, 0.2, 0.3, 0.03, 0.68), ell(0.3, 0.7, 0.27, 0.29)),
    "7": g(0.58, P(0, 0, 0.58, 0, 0.18, 1)),
    "8": g(0.58, ell(0.29, 0.24, 0.22, 0.24), ell(0.29, 0.73, 0.28, 0.27)),
    "9": g(0.58, ell(0.29, 0.3, 0.27, 0.3), P(0.56, 0.3, 0.48, 1)),
    a: g(0.56, ell(0.24, 0.7, 0.24, 0.3), P(0.5, 0.4, 0.5, 1)),
    b: g(0.55, P(0, 0, 0, 1), ell(0.26, 0.7, 0.25, 0.3)),
    c: g(0.5, arc(0.27, 0.7, 0.26, 0.3, -40, -320)),
    d: g(0.56, ell(0.25, 0.7, 0.25, 0.3), P(0.52, 0, 0.52, 1)),
    e: g(0.55, [0.03, 0.7, 0.53, 0.7].concat(arc(0.28, 0.7, 0.26, 0.3, 0, -315))),
    f: g(0.42, arc(0.32, 0.16, 0.14, 0.16, -10, -180).concat([0.18, 1]), P(0, 0.45, 0.36, 0.45)),
    g: g(0.56, ell(0.25, 0.66, 0.24, 0.26), [0.5, 0.4, 0.5, 1.12].concat(arc(0.27, 1.12, 0.23, 0.18, 0, 160))),
    h: g(0.5, P(0, 0, 0, 1), arc(0.22, 0.62, 0.22, 0.2, 180, 360).concat([0.44, 1])),
    i: g(0.16, P(0.06, 0.42, 0.06, 1), P(0.06, 0.17, 0.07, 0.2)),
    j: g(0.3, P(0.2, 0.42, 0.2, 1.15, 0.05, 1.3), P(0.2, 0.17, 0.21, 0.2)),
    k: g(0.45, P(0, 0, 0, 1), P(0.4, 0.4, 0, 0.72, 0.42, 1)),
    l: g(0.22, P(0.08, 0, 0.08, 0.9, 0.2, 1)),
    m: g(0.72, P(0, 0.4, 0, 1), arc(0.17, 0.58, 0.17, 0.18, 180, 360).concat([0.34, 1]), arc(0.51, 0.58, 0.17, 0.18, 180, 360).concat([0.68, 1])),
    n: g(0.5, P(0, 0.4, 0, 1), arc(0.22, 0.6, 0.22, 0.2, 180, 360).concat([0.44, 1])),
    o: g(0.55, ell(0.27, 0.7, 0.26, 0.3)),
    p: g(0.55, P(0, 0.4, 0, 1.32), ell(0.26, 0.7, 0.25, 0.3)),
    q: g(0.58, ell(0.25, 0.7, 0.25, 0.3), P(0.5, 0.4, 0.5, 1.32, 0.6, 1.22)),
    r: g(0.4, P(0, 0.4, 0, 1), arc(0.24, 0.64, 0.24, 0.22, 185, 320)),
    s: g(0.48, P(0.44, 0.46, 0.25, 0.4, 0.05, 0.47, 0.08, 0.63, 0.4, 0.75, 0.44, 0.9, 0.24, 1, 0, 0.94)),
    t: g(0.38, P(0.15, 0.08, 0.15, 0.92, 0.32, 1), P(0, 0.4, 0.36, 0.4)),
    u: g(0.5, [0, 0.4].concat(arc(0.22, 0.8, 0.22, 0.2, 180, 0)).concat([0.44, 0.4]), P(0.44, 0.4, 0.44, 1)),
    v: g(0.48, P(0, 0.4, 0.22, 1, 0.44, 0.4)),
    w: g(0.66, P(0, 0.4, 0.15, 1, 0.31, 0.6, 0.47, 1, 0.62, 0.4)),
    x: g(0.48, P(0, 0.4, 0.44, 1), P(0.44, 0.4, 0, 1)),
    y: g(0.48, P(0, 0.4, 0.22, 0.98), P(0.45, 0.4, 0.12, 1.32)),
    z: g(0.46, P(0, 0.4, 0.42, 0.4, 0, 1, 0.45, 1)),
    A: g(0.62, P(0, 1, 0.31, 0, 0.62, 1), P(0.13, 0.62, 0.5, 0.62)),
    B: g(0.55, P(0, 0, 0, 1), [0, 0, 0.3, 0].concat(arc(0.3, 0.24, 0.22, 0.24, -90, 90)).concat([0, 0.48]), [0, 0.48, 0.32, 0.48].concat(arc(0.32, 0.74, 0.24, 0.26, -90, 90)).concat([0, 1])),
    C: g(0.62, arc(0.34, 0.5, 0.33, 0.5, -40, -320)),
    D: g(0.62, P(0, 0, 0, 1), [0, 0, 0.18, 0].concat(arc(0.18, 0.5, 0.42, 0.5, -90, 90)).concat([0, 1])),
    E: g(0.5, P(0.48, 0, 0, 0, 0, 1, 0.5, 1), P(0, 0.5, 0.4, 0.5)),
    F: g(0.5, P(0.48, 0, 0, 0, 0, 1), P(0, 0.5, 0.4, 0.5)),
    G: g(0.68, arc(0.34, 0.5, 0.33, 0.5, -40, -320), P(0.4, 0.58, 0.66, 0.58, 0.66, 0.88)),
    H: g(0.6, P(0, 0, 0, 1), P(0.55, 0, 0.55, 1), P(0, 0.5, 0.55, 0.5)),
    I: g(0.18, P(0.08, 0, 0.08, 1)),
    K: g(0.58, P(0, 0, 0, 1), P(0.52, 0, 0, 0.6), P(0.2, 0.45, 0.55, 1)),
    L: g(0.48, P(0, 0, 0, 1, 0.45, 1)),
    M: g(0.78, P(0, 1, 0.06, 0, 0.37, 0.7, 0.68, 0, 0.74, 1)),
    N: g(0.64, P(0, 1, 0, 0, 0.58, 1, 0.58, 0)),
    P: g(0.55, [0, 1, 0, 0, 0.26, 0].concat(arc(0.26, 0.25, 0.25, 0.25, -90, 90)).concat([0, 0.5])),
    Q: g(0.68, ell(0.33, 0.5, 0.32, 0.5), P(0.4, 0.75, 0.68, 1.05)),
    R: g(0.58, [0, 1, 0, 0, 0.26, 0].concat(arc(0.26, 0.25, 0.25, 0.25, -90, 90)).concat([0, 0.5]), P(0.24, 0.5, 0.56, 1)),
    S: g(0.56, P(0.5, 0.1, 0.3, 0, 0.06, 0.08, 0.05, 0.32, 0.48, 0.58, 0.52, 0.86, 0.28, 1, 0, 0.92)),
    T: g(0.6, P(0, 0, 0.6, 0), P(0.3, 0, 0.3, 1)),
    V: g(0.62, P(0, 0, 0.3, 1, 0.6, 0)),
    X: g(0.62, P(0, 0, 0.6, 1), P(0.6, 0, 0, 1)),
    "+": g(0.5, P(0.04, 0.66, 0.46, 0.66), P(0.25, 0.45, 0.25, 0.87)),
    "-": g(0.42, P(0.04, 0.66, 0.38, 0.66)),
    "=": g(0.5, P(0.04, 0.56, 0.46, 0.56), P(0.04, 0.78, 0.46, 0.78)),
    "≠": g(0.5, P(0.04, 0.56, 0.46, 0.56), P(0.04, 0.78, 0.46, 0.78), P(0.34, 0.42, 0.16, 0.92)),
    "±": g(0.5, P(0.04, 0.6, 0.46, 0.6), P(0.25, 0.4, 0.25, 0.8), P(0.04, 0.94, 0.46, 0.94)),
    "(": g(0.3, arc(0.55, 0.5, 0.48, 0.6, -128, -232)),
    ")": g(0.3, arc(-0.25, 0.5, 0.48, 0.6, -52, 52)),
    "/": g(0.42, P(0.38, -0.02, 0.02, 1.04)),
    ".": g(0.14, P(0.05, 0.96, 0.07, 0.99)),
    ",": g(0.16, P(0.08, 0.94, 0.02, 1.14)),
    "·": g(0.18, P(0.07, 0.64, 0.09, 0.67)),
    ":": g(0.16, P(0.06, 0.5, 0.07, 0.53), P(0.06, 0.95, 0.07, 0.98)),
    ";": g(0.16, P(0.06, 0.5, 0.07, 0.53), P(0.08, 0.94, 0.02, 1.12)),
    "'": g(0.14, P(0.08, 0, 0.04, 0.25)),
    "!": g(0.16, P(0.07, 0, 0.07, 0.72), P(0.07, 0.95, 0.08, 0.98)),
    "|": g(0.16, P(0.06, -0.05, 0.06, 1.08)),
    ">": g(0.46, P(0.04, 0.42, 0.42, 0.66, 0.04, 0.9)),
    "<": g(0.46, P(0.42, 0.42, 0.04, 0.66, 0.42, 0.9)),
    "∫": g(0.42, P(0.42, 0.02, 0.33, -0.08, 0.24, 0.05, 0.18, 0.95, 0.1, 1.1, 0, 1.04)),
    "Σ": g(0.62, P(0.58, 0, 0, 0, 0.32, 0.5, 0, 1, 0.6, 1)),
    "π": g(0.6, P(0, 0.46, 0.12, 0.4, 0.58, 0.4), P(0.17, 0.4, 0.13, 1), P(0.42, 0.4, 0.43, 0.94, 0.52, 1)),
    "∞": g(0.8, lemniscate),
    "→": g(0.62, P(0, 0.66, 0.6, 0.66), P(0.46, 0.56, 0.6, 0.66, 0.46, 0.76)),
    "α": g(0.6, P(0.56, 0.42, 0.4, 0.86, 0.3, 1, 0.12, 0.98, 0.02, 0.76, 0.1, 0.48, 0.27, 0.42, 0.42, 0.7, 0.56, 1)),
    "Δ": g(0.62, P(0, 1, 0.31, 0, 0.62, 1, 0, 1)),
    "°": g(0.25, ell(0.1, 0.12, 0.08, 0.1)),
    "√": g(0.6, P(0, 0.65, 0.12, 0.58, 0.26, 1, 0.45, 0, 0.6, 0)),
  };

  function closeOf(s, i, o, c) {
    let d = 0;
    for (let j = i; j < s.length; j++) {
      if (s[j] === o) d++;
      else if (s[j] === c) {
        d--;
        if (d === 0) return j;
      }
    }
    return s.length;
  }

  function layoutSeq(s, size, r, slant, wob) {
    const out = [];
    let x = 0;
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if ((c === "^" || c === "_") && i + 1 < s.length) {
        let sub;
        if (s[i + 1] === "{") {
          const j = closeOf(s, i + 1, "{", "}");
          sub = s.slice(i + 2, j);
          i = j + 1;
        } else {
          sub = s[i + 1];
          i += 2;
        }
        const b = layoutSeq(sub, size * 0.62, r, slant, wob);
        const bb = bounds(b);
        shift(b, x - bb.x0 + size * 0.03, c === "^" ? -size * 0.52 : size * 0.3);
        for (let k = 0; k < b.length; k++) out.push(b[k]);
        x += bb.x1 - bb.x0 + size * 0.1;
        continue;
      }
      if (c === "[") {
        const j = closeOf(s, i, "[", "]");
        const inner = s.slice(i + 1, j);
        i = j + 1;
        let cut = -1;
        let d = 0;
        for (let q = 0; q < inner.length; q++) {
          const ch = inner[q];
          if (ch === "[" || ch === "{") d++;
          else if (ch === "]" || ch === "}") d--;
          else if (ch === "~" && d === 0) {
            cut = q;
            break;
          }
        }
        const k = size * 0.78;
        const num = layoutSeq(cut < 0 ? inner : inner.slice(0, cut), k, r, slant, wob);
        const den = layoutSeq(cut < 0 ? "" : inner.slice(cut + 1), k, r, slant, wob);
        const nb = bounds(num), db = bounds(den);
        const w = Math.max(nb.x1 - nb.x0, db.x1 - db.x0) + size * 0.3;
        const bar = -size * 0.34;
        shift(num, x + (w - (nb.x1 - nb.x0)) / 2 - nb.x0, bar - size * 0.2);
        shift(den, x + (w - (db.x1 - db.x0)) / 2 - db.x0, bar + size * 0.22 + k);
        for (let m = 0; m < num.length; m++) out.push(num[m]);
        out.push([x, bar + (r() - 0.5) * size * 0.06, x + w / 2, bar + (r() - 0.5) * size * 0.06, x + w, bar + (r() - 0.5) * size * 0.06]);
        for (let m = 0; m < den.length; m++) out.push(den[m]);
        x += w + size * 0.16;
        continue;
      }
      if (c === "√" && s[i + 1] === "{") {
        const j = closeOf(s, i + 1, "{", "}");
        const b = layoutSeq(s.slice(i + 2, j), size, r, slant, wob);
        i = j + 1;
        const bb = bounds(b);
        const top = Math.min(bb.y0, -size) - size * 0.18;
        const bw = bb.x1 - bb.x0;
        shift(b, x + size * 0.55 - bb.x0, 0);
        out.push([x, -size * 0.36, x + size * 0.12, -size * 0.44, x + size * 0.26, 0, x + size * 0.45, top, x + size * 0.7 + bw, top]);
        for (let m = 0; m < b.length; m++) out.push(b[m]);
        x += size * 0.82 + bw;
        continue;
      }
      i++;
      if (c === " ") {
        x += size * 0.32;
        continue;
      }
      const gl = G[c];
      if (!gl) continue;
      const sc = size * (1 + (r() - 0.5) * 0.12);
      const dy = (r() - 0.5) * size * 0.08;
      const sl = slant + (r() - 0.5) * 0.08;
      for (let si = 0; si < gl.s.length; si++) {
        const st = gl.s[si];
        const jx = (r() - 0.5) * size * wob;
        const jy = (r() - 0.5) * size * wob;
        const p = [];
        for (let q = 0; q < st.length; q += 2) {
          const gx = st[q], gy = st[q + 1];
          p.push(x + gx * sc + (1 - gy) * sc * sl + jx, (gy - 1) * sc + dy + jy);
        }
        out.push(p);
      }
      x += gl.w * sc + size * 0.13;
    }
    return out;
  }

  function yArea(x) {
    return 0.85 - 0.54 * Math.sin(((x - 0.08) / 0.9) * Math.PI);
  }

  const SKETCHES = [
    {
      k: [4, 6.5],
      f: function (hs) {
        return {
          w: 1, h: 1,
          s: [P(0, 0.78, 0.55, 1, 1, 0.8), P(0.5, 0, 0, 0.78), P(0.5, 0, 0.55, 1), P(0.5, 0, 1, 0.8), P(0, 0.78, 0.45, 0.62, 1, 0.8), P(0.5, 0, 0.45, 0.62)].concat(hatch([0.5, 0, 0.55, 1, 1, 0.8], 70, hs)),
        };
      },
    },
    {
      k: [3.5, 5.5],
      f: function (hs) {
        return {
          w: 1, h: 1,
          s: [P(0, 0.3, 0.7, 0.3, 0.7, 1, 0, 1, 0, 0.3), P(0, 0.3, 0.3, 0, 1, 0, 0.7, 0.3), P(1, 0, 1, 0.7, 0.7, 1)].concat(hatch([0.7, 0.3, 1, 0, 1, 0.7, 0.7, 1], 45, hs)),
        };
      },
    },
    {
      k: [4.5, 6.5],
      f: function () {
        return {
          w: 1, h: 0.9,
          s: [P(0, 0.68, 0.55, 0.9, 1, 0.7), P(0.25, 0.12, 0.55, 0.2, 0.8, 0.1, 0.5, 0.03, 0.25, 0.12), P(0, 0.68, 0.25, 0.12), P(0.55, 0.9, 0.55, 0.2), P(1, 0.7, 0.8, 0.1), P(0, 0.68, 0.45, 0.52, 1, 0.7), P(0.45, 0.52, 0.5, 0.03)],
        };
      },
    },
    {
      k: [3.5, 5.5],
      f: function (hs, r) {
        const s = [ell(0.5, 0.12, 0.38, 0.12), P(0.12, 0.12, 0.12, 0.88), P(0.88, 0.12, 0.88, 0.88), arc(0.5, 0.88, 0.38, 0.12, 0, 180)];
        if (r() < 0.5) {
          const h = hatch(arc(0.5, 0.12, 0.38, 0.12, 180, 0).concat(arc(0.5, 0.88, 0.38, 0.12, 0, 180)), 100, hs * 1.3);
          for (let i = 0; i < h.length; i++) s.push(h[i]);
        }
        return { w: 1, h: 1, s: s };
      },
    },
    { k: [4, 6], f: function () { return { w: 0.9, h: 1, s: [P(0.45, 0, 0.05, 0.86), P(0.45, 0, 0.85, 0.86), ell(0.45, 0.86, 0.4, 0.12), P(0.45, 0, 0.45, 0.86), P(0.45, 0.86, 0.85, 0.86)] }; } },
    { k: [4, 6], f: function () { return { w: 1, h: 1, s: [ell(0.5, 0.5, 0.5, 0.5), ell(0.5, 0.5, 0.5, 0.14), arc(0.5, 0.27, 0.42, 0.1, 0, 180), arc(0.5, 0.73, 0.42, 0.1, 0, 180), arc(0.5, 0.5, 0.2, 0.5, -90, 90)] }; } },
    {
      k: [4, 5.5],
      f: function (hs) {
        const a0 = -35, a1 = 55;
        const c0 = (a0 * Math.PI) / 180, c1 = (a1 * Math.PI) / 180;
        return {
          w: 1, h: 1,
          s: [ell(0.5, 0.5, 0.48, 0.48), P(0.5, 0.5, 0.5 + 0.48 * Math.cos(c0), 0.5 + 0.48 * Math.sin(c0)), P(0.5, 0.5, 0.5 + 0.48 * Math.cos(c1), 0.5 + 0.48 * Math.sin(c1))].concat(hatch([0.5, 0.5].concat(arc(0.5, 0.5, 0.48, 0.48, a0, a1)), 30, hs)),
        };
      },
    },
    {
      k: [8, 11],
      f: function () {
        const c = [];
        for (let i = 0; i <= 40; i++) c.push(0.04 + (0.94 * i) / 40, 0.3 - 0.2 * Math.sin((i / 40) * Math.PI * 3));
        return { w: 1, h: 0.6, s: [P(0, 0.3, 1, 0.3), P(0.95, 0.27, 1, 0.3, 0.95, 0.33), P(0.1, 0.6, 0.1, 0), P(0.07, 0.05, 0.1, 0, 0.13, 0.05), c] };
      },
    },
    {
      k: [6, 8],
      f: function () {
        const b1 = [], b2 = [];
        for (let i = 0; i <= 20; i++) {
          const x = 0.56 + (0.42 * i) / 20;
          const y = 0.5 - 0.03 / (x - 0.5);
          b1.push(x, y);
          b2.push(1 - x, 1 - y);
        }
        return { w: 1, h: 1, s: [P(0, 0.5, 1, 0.5), P(0.5, 1, 0.5, 0), b1, b2] };
      },
    },
    { k: [5, 7], f: function () { return { w: 1, h: 1, s: [P(0, 0.6, 1, 0.6), P(0.4, 1, 0.4, 0), P(0.05, 0.95, 0.95, 0.1), P(0.05, 0.15, 0.9, 0.9), P(0.9, 0.57, 0.96, 0.6, 0.9, 0.63)] }; } },
    {
      k: [6, 8],
      f: function () {
        const s = [P(0, 0, 1, 0, 1, 0.22, 0, 0.22, 0, 0)];
        for (let k = 1; k < 20; k++) s.push(P(k / 20, 0, k / 20, k % 5 === 0 ? 0.12 : 0.07));
        return { w: 1, h: 0.22, s: s };
      },
    },
    {
      k: [6, 9],
      f: function () {
        const s = [P(0, 0.92, 1, 0.92), P(0.03, 1, 0.03, 0.02), P(0, 0.08, 0.03, 0.02, 0.06, 0.08)];
        for (let k = 0; k < 5; k++) s.push(arc(0.14 + k * 0.19, 0.92, 0.08, 0.75 - (k % 2) * 0.25 - k * 0.04, 180, 360));
        return { w: 1, h: 1, s: s };
      },
    },
    {
      k: [7, 9],
      f: function () {
        const s = [P(0, 0.5, 1, 0.5), arc(0.5, 0.5, 0.5, 0.5, 180, 360), arc(0.5, 0.5, 0.32, 0.32, 180, 360)];
        for (let a = 190; a < 360; a += 10) {
          const t = (a * Math.PI) / 180;
          const r0 = a % 30 === 0 ? 0.4 : 0.45;
          s.push(P(0.5 + Math.cos(t) * r0, 0.5 + Math.sin(t) * r0, 0.5 + Math.cos(t) * 0.5, 0.5 + Math.sin(t) * 0.5));
        }
        return { w: 1, h: 0.5, s: s };
      },
    },
    {
      k: [5, 7],
      f: function (hs) {
        return {
          w: 1, h: 0.7,
          s: [ell(0.35, 0.35, 0.33, 0.33), ell(0.65, 0.35, 0.33, 0.33)].concat(hatch(arc(0.35, 0.35, 0.33, 0.33, -63, 63).concat(arc(0.65, 0.35, 0.33, 0.33, 117, 243)), 45, hs)),
        };
      },
    },
    {
      k: [3.5, 5],
      f: function (hs) {
        const t = [0, 1, 0.55, 0, 1, 0.85];
        return { w: 1, h: 1, s: [t.concat([0, 1])].concat(hatch(t, -30, hs)) };
      },
    },
    {
      k: [6, 8],
      f: function (hs) {
        const c = [];
        for (let i = 0; i <= 24; i++) {
          const x = 0.08 + (0.9 * i) / 24;
          c.push(x, yArea(x));
        }
        const reg = [];
        for (let i = 0; i <= 12; i++) {
          const x = 0.35 + (0.3 * i) / 12;
          reg.push(x, yArea(x));
        }
        reg.push(0.65, 0.88, 0.35, 0.88);
        return { w: 1, h: 1, s: [P(0, 0.88, 1, 0.88), P(0.06, 1, 0.06, 0), c, P(0.35, 0.88, 0.35, yArea(0.35)), P(0.65, 0.88, 0.65, yArea(0.65))].concat(hatch(reg, 45, hs)) };
      },
    },
    {
      k: [4.5, 6],
      f: function () {
        const out = [], inn = [];
        for (let k = 0; k <= 10; k++) {
          const a = ((-90 + k * 36) * Math.PI) / 180;
          out.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a));
        }
        for (let k = 0; k <= 5; k++) {
          const a = ((-90 + k * 72) * Math.PI) / 180;
          inn.push(0.5 + 0.26 * Math.cos(a), 0.5 + 0.26 * Math.sin(a));
        }
        const s = [out, inn];
        for (let k = 0; k < 5; k++) {
          const a = ((-90 + k * 72) * Math.PI) / 180;
          s.push(P(0.5 + 0.26 * Math.cos(a), 0.5 + 0.26 * Math.sin(a), 0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)));
        }
        return { w: 1, h: 1, s: s };
      },
    },
    {
      k: [5, 7],
      f: function () {
        const c = [];
        for (let i = 0; i <= 24; i++) {
          const x = 0.1 + (0.8 * i) / 24;
          c.push(x, 0.85 - 0.75 * Math.pow((x - 0.5) / 0.4, 2));
        }
        return { w: 1, h: 1, s: [P(0, 0.7, 1, 0.7), P(0.5, 1, 0.5, 0), c] };
      },
    },
    { k: [4, 5.5], f: function (hs) { return { w: 1, h: 1, s: [ell(0.5, 0.5, 0.48, 0.48), P(0.5, 0.02, 0.5, 0.98)].concat(hatch(arc(0.5, 0.5, 0.48, 0.48, -90, 90), 45, hs)) }; } },
    {
      k: [4, 5.5],
      f: function (_hs, _r, txt) {
        const s = [arc(0.32, 0.5, 0.3, 0.55, -140, -220)];
        const rows = ["0 1 0 1", "0 1 1 0", "1 0 0 1"];
        for (let i = 0; i < rows.length; i++) {
          const t = txt(rows[i], 0.16);
          shift(t, 0.14, 0.32 + i * 0.25);
          for (let j = 0; j < t.length; j++) s.push(t[j]);
        }
        s.push(arc(0.53, 0.5, 0.3, 0.55, -40, 40));
        return { w: 0.85, h: 1, s: s };
      },
    },
  ];

  const FORMULAS = [
    "(a+b)^2=a^2+2ab+b^2", "D=b^2-4ac", "a_n=a_1+d(n-1)", "e=2,718", "π=3,14", "tg(2a)=[2tga~1-tg^2a]",
    "cos2x=cos^2x-sin^2x", "sin^2x+cos^2x=1", "lim_{x→∞}f(x)=∞", "log_ab", "log_2=0,693", "S_n=[b_1(1-q^n)~1-q]",
    "ctgX=[cosX~sinX]", "tgX=[sinX~cosX]", "y=kx+b", "√{a^2+b^2}", "x_{1,2}=[-b±√{D}~2a]", "∫f(x)dx=F(x)+C",
    "Σ[x^n~n!]", "f(x)=√{x}", "y=ax^2+bx+c", "2x+5=3x-1", "x^a·x^b=x^{a+b}", "(x^2+a)=([y~2])^2", "lg100=2",
    "2^x=8", "S=πR^2", "L=2πR", "V=[4~3]πR^3", "a^2+b^2=c^2", "sin(a+b)", "ctg(-x)=-ctgx",
    "lim[√{n^3+1}+n~n-√{3n+2}]", "y=sinx", "e^xcosx", "log_ax=[1~k]", "P=2(a+b)", "A(x_1;y_1)", "137",
    "lg_{10}e", "2,302", "k=[y_2-y_1~x_2-x_1]", "Δt=[1~2]", "(a-b)^3", "f'(x)=0", "∫_a^bxdx", "sinα=[a~c]",
    "R2L", "3x-2y=6", "[x~2]+[x~3]=5", "tg(-x)", "b_n=b_1q^{n-1}", "x≠0", "x>0", "|x|=3", "S=[a+b~2]h",
    "y=x^3", "cos(-x)=cosx", "e^{x}=[1~x]", "∫[du~u]=ln|u|+C", "Σ_{n=1}^∞[1~n^2]", "[P(x)~Q(x)]",
    "G(x)+R^2", "x+y=7", "R_0=3πL", "b=√{c^2-a^2}", "[a~sinA]=[b~sinB]", "80:00=80,0", "(1+[1~n])^n",
    "2πr", "4X+2X-1", "Δ=b^2-4ac", "y'=2x", "S_Δ=√{p(p-a)(p-b)}", "x^2-y^2=(x-y)(x+y)", "tg(x)=[1~ctgx]",
  ];
  const SHORT = ["x", "y", "n", "a", "2", "3", "5", "7", "0", "1", "+", "=", "π", "Σ", "∞", "→", "x^2", "√{x}", "e", "k", "f(x)", "n!", "-1", "b", "α", "Δx", "[1~2]", "x_n", "ln", "dx", "4", "9", "n=1", "y^2", "13"];

  function rng(seed) {
    let a = ((seed * 2654435761) >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mod(a, m) {
    return ((a % m) + m) % m;
  }

  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }

  function makeItem(strokes, cx, cy, angDeg) {
    const b = bounds(strokes);
    const mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
    const a = (angDeg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
    const path = new Path2D();
    const lens = [], cum = [];
    let total = 0, rr = 0;
    const s = strokes.map(function (st) {
      const p = [];
      let len = 0;
      for (let q = 0; q < st.length; q += 2) {
        const dx = st[q] - mx, dy = st[q + 1] - my;
        const x = dx * ca - dy * sa, y = dx * sa + dy * ca;
        p.push(x, y);
        rr = Math.max(rr, Math.hypot(x, y));
        if (q === 0) path.moveTo(x, y);
        else {
          path.lineTo(x, y);
          len += Math.hypot(x - p[q - 2], y - p[q - 1]);
        }
      }
      cum.push(total);
      lens.push(len);
      total += len;
      return p;
    });
    return { x: cx, y: cy, path: path, s: s, lens: lens, cum: cum, total: total, r: rr + 3 };
  }

  function buildField(adv) {
    const r = rng(Math.round(adv.seed));
    const size = clamp(adv.textSize, 4, 40);
    const pad = Math.max(0, adv.gap) / 2;
    const slant = adv.slant / 100;
    const wob = adv.wobble / 100;
    const tilt = adv.tilt;
    const hsDesign = Math.max(1, adv.hatchSpacing);
    const density = Math.max(0, adv.density) / 100;
    const GW = TW / CELL, GH = TH / CELL;
    const occ = new Uint8Array(GW * GH);
    const items = [];
    const picks = [];

    function rotBox(w, h, ang, p) {
      const a = (ang * Math.PI) / 180;
      const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
      return [(w * c + h * s) / 2 + p, (w * s + h * c) / 2 + p];
    }

    function tryPlace(cx, cy, hw, hh) {
      const x0 = Math.floor((cx - hw) / CELL), x1 = Math.floor((cx + hw) / CELL);
      const y0 = Math.floor((cy - hh) / CELL), y1 = Math.floor((cy + hh) / CELL);
      if (x1 - x0 >= GW || y1 - y0 >= GH) return false;
      for (let gy = y0; gy <= y1; gy++) {
        const row = mod(gy, GH) * GW;
        for (let gx = x0; gx <= x1; gx++) if (occ[row + mod(gx, GW)]) return false;
      }
      for (let gy = y0; gy <= y1; gy++) {
        const row = mod(gy, GH) * GW;
        for (let gx = x0; gx <= x1; gx++) occ[row + mod(gx, GW)] = 1;
      }
      return true;
    }

    function txt(s, z) {
      return layoutSeq(s, z, r, slant, wob);
    }

    const sketchCount = Math.round(Math.max(0, adv.sketchCount));
    for (let n = 0; n < sketchCount; n++) {
      const def = SKETCHES[n % SKETCHES.length];
      const S = size * (def.k[0] + r() * (def.k[1] - def.k[0]));
      const res = def.f(hsDesign / S, r, txt);
      const ang = (r() * 2 - 1) * tilt * 0.6;
      const box = rotBox(res.w * S, res.h * S, ang, pad);
      for (let a = 0; a < 80; a++) {
        const cx = r() * TW, cy = r() * TH;
        if (!tryPlace(cx, cy, box[0], box[1])) continue;
        const strokes = res.s.map(function (st) {
          return st.map(function (v) { return v * S; });
        });
        items.push(makeItem(strokes, cx, cy, ang));
        picks.push(items.length - 1);
        break;
      }
    }

    function tpl(list) {
      return list.map(function (f) {
        const b = bounds(layoutSeq(f, 1, function () { return 0.5; }, slant, 0));
        return { w: b.x1 - b.x0, h: b.y1 - b.y0 };
      });
    }

    const ft = tpl(FORMULAS);
    const tries = Math.round(16000 * density);
    for (let t = 0; t < tries; t++) {
      const fi = Math.floor(r() * FORMULAS.length);
      const sz = size * (0.85 + r() * 0.4);
      const ang = (r() * 2 - 1) * tilt;
      const cx = r() * TW, cy = r() * TH;
      const box = rotBox(ft[fi].w * sz, ft[fi].h * sz, ang, pad);
      if (!tryPlace(cx, cy, box[0], box[1])) continue;
      items.push(makeItem(layoutSeq(FORMULAS[fi], sz, r, slant, wob), cx, cy, ang));
      picks.push(items.length - 1);
    }

    const st = tpl(SHORT);
    const shortTries = Math.round(9000 * density);
    for (let t = 0; t < shortTries; t++) {
      const fi = Math.floor(r() * SHORT.length);
      const sz = size * (0.8 + r() * 0.3);
      const ang = (r() * 2 - 1) * tilt;
      const cx = r() * TW, cy = r() * TH;
      const box = rotBox(st[fi].w * sz, st[fi].h * sz, ang, pad * 0.7);
      if (!tryPlace(cx, cy, box[0], box[1])) continue;
      items.push(makeItem(layoutSeq(SHORT[fi], sz, r, slant, wob), cx, cy, ang));
    }

    const dots = Math.round(Math.max(0, adv.dotCount));
    for (let n = 0; n < dots; n++) {
      for (let a = 0; a < 8; a++) {
        const cx = r() * TW, cy = r() * TH;
        const mark = r();
        const w = mark < 0.75 ? 0.6 : size * 0.4;
        if (!tryPlace(cx, cy, w / 2 + 1, w / 2 + 1)) continue;
        const s = mark < 0.75
          ? [[0, 0, 0.5, 0.25]]
          : mark < 0.9
            ? [[-w / 2, 0, w / 2, 0], [0, -w / 2, 0, w / 2]]
            : [[-w / 2, 0, w / 2, 0]];
        items.push(makeItem(s, cx, cy, (r() * 2 - 1) * 20));
        break;
      }
    }
    return { items: items, picks: picks };
  }

  function parseColor(c) {
    if (typeof c !== "string") return null;
    const m = c.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/i);
    if (!m) return null;
    const s = m[0];
    if (s[0] === "#") {
      let h = s.slice(1);
      if (h.length === 3 || h.length === 4) {
        h = h.split("").map(function (x) { return x + x; }).join("");
      }
      const n = parseInt(h.slice(0, 6), 16);
      if (isNaN(n)) return null;
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255, h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
    }
    const p = s.replace(/rgba?\(|\)/gi, "").split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
    if (p.length < 3) return null;
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }

  function colorLut(ink, flash) {
    const a = parseColor(ink) || [218, 224, 214, 0.17];
    const b = parseColor(flash) || [184, 242, 90, 0.78];
    const out = [];
    for (let i = 0; i <= 32; i++) {
      const t = i / 32;
      out.push(
        "rgba(" +
          Math.round(a[0] + (b[0] - a[0]) * t) + "," +
          Math.round(a[1] + (b[1] - a[1]) * t) + "," +
          Math.round(a[2] + (b[2] - a[2]) * t) + "," +
          (a[3] + (b[3] - a[3]) * t).toFixed(3) +
        ")"
      );
    }
    return out;
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function strokePart(ctx, pts, len) {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    let acc = 0;
    for (let q = 2; q < pts.length; q += 2) {
      const x0 = pts[q - 2], y0 = pts[q - 1], x1 = pts[q], y1 = pts[q + 1];
      const d = Math.hypot(x1 - x0, y1 - y0);
      if (acc + d >= len) {
        const t = d > 0 ? (len - acc) / d : 0;
        ctx.lineTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
        break;
      }
      ctx.lineTo(x1, y1);
      acc += d;
    }
    ctx.stroke();
  }

  let sharedField = null;
  let sharedLut = null;
  const instances = new WeakMap();

  function getSharedField() {
    if (!sharedField) sharedField = buildField(ADV);
    return sharedField;
  }

  function getSharedLut() {
    if (!sharedLut) sharedLut = colorLut(PROPS.ink, ADV.flashColor);
    return sharedLut;
  }

  function mountContainer(container) {
    if (instances.has(container)) return;

    const canvas = document.createElement("canvas");
    canvas.className = "matcha-chalkflow-canvas";
    canvas.setAttribute("aria-hidden", "true");
    container.insertBefore(canvas, container.firstChild);

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove();
      return;
    }

    let W = 0, H = 0, dpr = 1;
    let cachedBgFill = "rgba(19,21,25,1)";
    let cachedVigGrad = null;
    let isVisible = true;
    let isFocused = typeof document.hasFocus === "function" ? document.hasFocus() : true;
    const IDLE_FRAME_MS = 1000 / 30;
    let lastDraw = 0;

    function rebuildCache() {
      const cs = getComputedStyle(container);
      const bg = parseColor(cs.backgroundColor) || [19, 21, 25, 1];
      cachedBgFill = bg[3] > 0 ? "rgba(" + bg[0] + "," + bg[1] + "," + bg[2] + "," + bg[3] + ")" : "";
      const cw = canvas.width, ch = canvas.height;
      const vig = clamp(ADV.vignette, 0, 100) / 100;
      if (vig > 0 && cw > 1 && ch > 1) {
        const gr = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.22, cw / 2, ch / 2, Math.hypot(cw, ch) / 2);
        gr.addColorStop(0, "rgba(0,0,0,0)");
        gr.addColorStop(1, "rgba(0,0,0," + vig + ")");
        cachedVigGrad = gr;
      } else {
        cachedVigGrad = null;
      }
    }

    function resize() {
      W = container.clientWidth || container.offsetWidth || 0;
      H = container.clientHeight || container.offsetHeight || 0;
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      rebuildCache();
    }
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let io = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(function (entries) {
        isVisible = Boolean(entries[0] && entries[0].isIntersecting);
        if (isVisible) ensureRun();
      }, { threshold: 0.01 });
      io.observe(container);
    }

    function onFocus() { isFocused = true; ensureRun(); }
    function onBlur() { isFocused = false; }
    function onVis() { if (!document.hidden) ensureRun(); }
    window.addEventListener("focus", onFocus, { passive: true });
    window.addEventListener("blur", onBlur, { passive: true });
    document.addEventListener("visibilitychange", onVis, { passive: true });

    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ptr = { x: 0, y: 0, inside: false, down: false };
    let over = 0, down = 0;

    function updatePtr(e) {
      const rect = container.getBoundingClientRect();
      ptr.x = e.clientX - rect.left;
      ptr.y = e.clientY - rect.top;
    }
    function onMove(e) { updatePtr(e); ptr.inside = true; }
    function onEnter(e) { updatePtr(e); ptr.inside = true; }
    function onLeave() { ptr.inside = false; }
    function onDown(e) { updatePtr(e); ptr.down = true; }
    function onUp() { ptr.down = false; }

    container.addEventListener("pointermove", onMove);
    container.addEventListener("pointerenter", onEnter);
    container.addEventListener("pointerleave", onLeave);
    container.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);

    const field = getSharedField();
    const lut = getSharedLut();
    const items = field.items;
    const active = new Map();
    let T = 0, ox = 0, oy = 0;
    let spawnAcc = -1;
    let last = -1;
    let raf = 0;
    let disposed = false;

    function ensureRun() {
      if (!disposed && !raf && isVisible && isFocused && !document.hidden) {
        last = -1;
        lastDraw = 0;
        raf = requestAnimationFrame(loop);
      }
    }

    function loop(now) {
      if (disposed || !isVisible || !isFocused || document.hidden) {
        raf = 0;
        last = -1;
        return;
      }
      raf = requestAnimationFrame(loop);

      if (!ptr.inside && !ptr.down && lastDraw && now - lastDraw < IDLE_FRAME_MS) {
        return;
      }

      let dt = last < 0 ? 0 : (now - last) / 1000;
      last = now;
      lastDraw = now;
      if (dt > 0.08) dt = 0.08;
      if (W < 2 || H < 2) return;

      const sp = reduce ? 0 : clamp(PROPS.speed, 0, 100) / 50;
      const dtA = dt * sp;
      T += dtA;

      const u = (H / 800) * (Math.max(10, PROPS.scale) / 100);
      const VW = W / u, VH = H / u;

      const rate = (ADV.driftRate / 100) * (W / u);
      const ang = (mod(PROPS.direction, 360) * Math.PI) / 180;
      ox = mod(ox - Math.cos(ang) * rate * dtA, TW);
      oy = mod(oy - Math.sin(ang) * rate * dtA, TH);

      const fade = ADV.fadeMs / 1000;
      const blank = ADV.blankMs / 1000;
      const settle = Math.max(0.001, ADV.settleMs / 1000);
      active.forEach(function (A, idx) {
        if (T - A.t0 > fade + blank + A.D + settle) active.delete(idx);
      });

      const spawnInt = Math.max(0.05, ADV.spawnMs / 1000);
      const maxActive = clamp(Math.round(PROPS.rewrites), 0, 40);
      if (spawnAcc < 0) spawnAcc = spawnInt;
      spawnAcc += dtA;
      let guard = 0;
      while (sp > 0 && spawnAcc >= spawnInt && guard++ < 8) {
        spawnAcc -= spawnInt;
        if (active.size >= maxActive || field.picks.length === 0) continue;
        for (let tries = 0; tries < 40; tries++) {
          const idx = field.picks[Math.floor(Math.random() * field.picks.length)];
          if (active.has(idx)) continue;
          const it = items[idx];
          const sx = mod(it.x - ox, TW), sy = mod(it.y - oy, TH);
          const m = Math.min(it.r, 40);
          const okX = VW >= TW - 1 || (sx > m && sx < VW - m);
          const okY = VH >= TH - 1 || (sy > m && sy < VH - m);
          if (!okX || !okY) continue;
          const wMin = Math.max(0.05, ADV.writeMinMs / 1000);
          const wMax = Math.max(wMin, ADV.writeMaxMs / 1000);
          const kRatio = clamp(it.total / (ADV.textSize * 70), 0, 1);
          active.set(idx, { t0: T, D: wMin + (wMax - wMin) * kRatio });
          break;
        }
      }
      if (spawnAcc > spawnInt) spawnAcc = spawnInt;

      const hov = reduce ? 0 : Math.max(0, ADV.hover) / 50;
      const tin = Math.max(0.01, ADV.hoverInMs / 1000) / 3;
      const tout = Math.max(0.01, ADV.hoverOutMs / 1000) / 3;
      const tgt = ptr.inside ? 1 : 0;
      over += (tgt - over) * (1 - Math.exp(-dt / (tgt > over ? tin : tout)));
      const dTgt = ptr.down ? 1 : 0;
      down += (dTgt - down) * (1 - Math.exp(-dt / (dTgt > down ? tin : tout)));
      const pAmt = over * hov;
      const R = (ADV.hoverRadius / 100) * VW;
      const pushMax = ((ADV.hoverPush * (W / 1200)) / u) * (1 + down * (ADV.pressBoost / 100 - 1));
      const mxd = ptr.x / u, myd = ptr.y / u;

      const cw = canvas.width, ch = canvas.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, cw, ch);

      if (cachedBgFill) {
        ctx.fillStyle = cachedBgFill;
        ctx.fillRect(0, 0, cw, ch);
      }

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = (clamp(PROPS.stroke, 0.5, 8) * 0.65) / (Math.max(10, PROPS.scale) / 100);
      const baseAlpha = clamp(ADV.inkOpacity, 0, 100) / 100;
      ctx.globalAlpha = baseAlpha;
      const k = dpr * u;
      let cur = -1;

      for (let n = 0; n < items.length; n++) {
        const it = items[n];
        const A = active.get(n);
        const sx0 = mod(it.x - ox, TW), sy0 = mod(it.y - oy, TH);
        for (let X = sx0 - TW; X < VW + it.r; X += TW) {
          if (X + it.r < 0) continue;
          for (let Y = sy0 - TH; Y < VH + it.r; Y += TH) {
            if (Y + it.r < 0) continue;
            let px = 0, py = 0, f = 0;
            if (pAmt > 0.001 && R > 0) {
              const dx = X - mxd, dy = Y - myd;
              const d = Math.hypot(dx, dy);
              if (d < R) {
                const q = 1 - d / R;
                f = q * q * (3 - 2 * q) * pAmt;
                const push = (pushMax * f) / (d || 1);
                px = dx * push;
                py = dy * push;
              }
            }
            ctx.setTransform(k, 0, 0, k, (X + px) * k, (Y + py) * k);
            if (!A) {
              const li = Math.min(32, Math.round(f * 32));
              if (li !== cur) {
                ctx.strokeStyle = lut[li];
                cur = li;
              }
              ctx.stroke(it.path);
              continue;
            }
            cur = -1;
            const e = T - A.t0;
            if (e < fade) {
              const a = 1 - Math.pow(e / fade, 2);
              ctx.globalAlpha = baseAlpha * a;
              ctx.strokeStyle = lut[Math.min(32, Math.round(f * 32))];
              ctx.stroke(it.path);
              ctx.globalAlpha = baseAlpha;
            } else if (e >= fade + blank) {
              const tw = e - fade - blank;
              for (let s = 0; s < it.s.length; s++) {
                const sk = it.total > 0 ? (A.D * it.cum[s]) / it.total : 0;
                const dk = it.total > 0 ? (A.D * it.lens[s]) / it.total : 0;
                if (tw < sk) break;
                if (tw >= sk + dk) {
                  const b = clamp(1 - (tw - sk - dk) / settle, 0, 1);
                  ctx.strokeStyle = lut[Math.min(32, Math.round(Math.max(b, f) * 32))];
                  strokePart(ctx, it.s[s], Infinity);
                } else {
                  const pr = dk > 1e-6 ? easeInOutCubic((tw - sk) / dk) : 1;
                  ctx.strokeStyle = lut[32];
                  strokePart(ctx, it.s[s], it.lens[s] * pr);
                }
              }
            }
          }
        }
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      if (cachedVigGrad) {
        ctx.fillStyle = cachedVigGrad;
        ctx.fillRect(0, 0, cw, ch);
      }
    }

    ensureRun();

    instances.set(container, function destroy() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      if (io) io.disconnect();
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVis);
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerenter", onEnter);
      container.removeEventListener("pointerleave", onLeave);
      container.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      canvas.remove();
      instances.delete(container);
    });
  }

  function unmountContainer(container) {
    const destroy = instances.get(container);
    if (destroy) destroy();
  }

  function syncEmptyGroups() {
    const allGroups = document.querySelectorAll(".monaco-workbench .part.editor .editor-group-container");
    for (let i = 0; i < allGroups.length; i++) {
      const grp = allGroups[i];
      if (grp.classList.contains("empty")) mountContainer(grp);
      else unmountContainer(grp);
    }
  }

  let syncTimer = 0;
  function scheduleSync() {
    if (syncTimer) return;
    syncTimer = setTimeout(function () {
      syncTimer = 0;
      syncEmptyGroups();
    }, 150);
  }

  let editorRoot = null;
  let editorObs = null;

  function attachEditorObserver() {
    const ed = document.querySelector(".monaco-workbench .part.editor");
    if (!ed || ed === editorRoot) return Boolean(editorRoot);
    if (editorObs) editorObs.disconnect();
    editorRoot = ed;
    editorObs = new MutationObserver(function (mutations) {
      for (let i = 0; i < mutations.length; i++) {
        const t = mutations[i].target;
        if (t && t.nodeType === 1 && (t.classList.contains("editor-group-container") || t.classList.contains("split-view-container"))) {
          scheduleSync();
          return;
        }
      }
    });
    editorObs.observe(editorRoot, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class"],
    });
    syncEmptyGroups();
    return true;
  }

  function init() {
    if (!document.body) return;
    if (!attachEditorObserver()) {
      const bootTimer = setInterval(function () {
        if (attachEditorObserver()) clearInterval(bootTimer);
      }, 600);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
