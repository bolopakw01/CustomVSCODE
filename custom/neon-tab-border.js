/* Neon Border — Originkit (Vanilla JS port for Matcha Acid active editor tabs) */
(function () {
  "use strict";

  const CFG = {
    color: "#B8F25A",
    radius: 8,
    thickness: 1.6,
    borderSize: 48,
    glow: 100,
    movement: "continuous",
    speed: 14,
  };

  const EDGE_COPIES = 2;
  const GLOW_LAYERS = [
    { blur: 2.5, opacity: 0.55, reach: 0.35 },
    { blur: 5.5, opacity: 0.32, reach: 0.7 },
    { blur: 10.0, opacity: 0.18, reach: 1.0 },
  ];
  const MAX_GLOW_BLUR = 10.0;
  const MAX_GLOW_REACH = 2.5;
  const ARC_SAMPLES = 24;
  const MIN_ARC = 0.015;

  const SLOWEST_CYCLE = 30;
  const FASTEST_CYCLE = 4;
  const SLOWEST_STEP = 3;
  const FASTEST_STEP = 0.35;
  const STEP_EASE = [0.72, 0.16, 0.18, 1.05];
  const GLIDE_EASE = [0.65, 0, 0.35, 1];

  function withAlpha(input, alpha) {
    const a = Math.max(0, Math.min(1, alpha));
    if (typeof input !== "string") return "rgba(0,0,0," + a + ")";
    const s = input.trim();

    const hex = s.match(/^#([0-9a-f]{3,8})$/i);
    if (hex) {
      let h = hex[1];
      if (h.length === 3 || h.length === 4) {
        h = h
          .split("")
          .map(function (c) {
            return c + c;
          })
          .join("");
      }
      const n = parseInt(h.slice(0, 6), 16);
      if (!Number.isFinite(n)) return "rgba(0,0,0," + a + ")";
      return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a.toFixed(4) + ")";
    }

    const rgb = s.match(/^rgba?\(([^)]+)\)/i);
    if (rgb) {
      const parts = rgb[1].split(",").map(function (v) {
        return parseFloat(v);
      });
      if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
        return "rgba(" + parts[0] + "," + parts[1] + "," + parts[2] + "," + a.toFixed(4) + ")";
      }
    }
    return "rgba(0,0,0," + a + ")";
  }

  function perimeterPoint(u, w, h) {
    const d = (((u % 1) + 1) % 1) * 2 * (w + h);
    if (d < w) return [d, 0];
    if (d < w + h) return [w, d - w];
    if (d < w * 2 + h) return [w - (d - w - h), h];
    return [0, h - (d - w * 2 - h)];
  }

  function cornerLap(k, w, h) {
    const p = 2 * (w + h);
    const at = [0, w / p, (w + h) / p, (w * 2 + h) / p];
    return Math.floor(k / 4) + at[((k % 4) + 4) % 4];
  }

  function perimeterAngle(u, w, h) {
    const pt = perimeterPoint(u, w, h);
    return (Math.atan2(pt[0] - w / 2, h / 2 - pt[1]) * 180) / Math.PI;
  }

  function buildArc(lap, lengthPct, w, h, color) {
    const fw = w > 0 ? w : 120;
    const fh = h > 0 ? h : 28;
    const len = Math.max(0, Math.min(100, lengthPct));
    const span = Math.max(MIN_ARC, (len / 100) * 0.5);
    const solidT = len / 100;

    const stops = [];
    let base = 0;
    let prev = 0;
    let acc = 0;

    for (let i = 0; i <= ARC_SAMPLES; i++) {
      const f = i / ARC_SAMPLES;
      const angle = perimeterAngle(lap + (f - 0.5) * span, fw, fh);
      if (i === 0) {
        base = angle;
      } else {
        let d = angle - prev;
        while (d > 180) d -= 360;
        while (d < -180) d += 360;
        acc += d;
      }
      prev = angle;

      const t = Math.abs(f - 0.5) * 2;
      const k = solidT >= 1 ? 1 : t <= solidT ? 1 : 1 - (t - solidT) / (1 - solidT);
      stops.push(withAlpha(color, k * k * (3 - 2 * k)) + " " + acc.toFixed(2) + "deg");
    }

    const end = acc.toFixed(2);
    stops.push(withAlpha(color, 0) + " " + end + "deg");
    stops.push(withAlpha(color, 0) + " 360deg");

    return "conic-gradient(from " + base.toFixed(2) + "deg at 50% 50%, " + stops.join(", ") + ")";
  }

  function makeEaseFn(pts) {
    const x1 = pts[0], y1 = pts[1], x2 = pts[2], y2 = pts[3];
    if (x1 === y1 && x2 === y2) {
      return function (t) {
        return t;
      };
    }
    function bez(a, b, t) {
      const u = 1 - t;
      return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
    }
    return function (t) {
      const x = Math.max(0, Math.min(1, t));
      let s = x;
      for (let i = 0; i < 8; i++) {
        const cx = bez(x1, x2, s) - x;
        const u = 1 - s;
        const dx = 3 * u * u * x1 + 6 * u * s * (x2 - x1) + 3 * s * s * (1 - x2);
        if (Math.abs(dx) < 1e-6) break;
        s -= cx / dx;
        s = Math.max(0, Math.min(1, s));
      }
      return bez(y1, y2, s);
    };
  }

  const stepEase = makeEaseFn(STEP_EASE);
  const glideEase = makeEaseFn(GLIDE_EASE);

  function createBand(r, offset, radius) {
    const el = document.createElement("div");
    el.className = "matcha-neon-band";
    const inset = offset - r;
    el.style.inset = inset.toFixed(2) + "px";
    el.style.padding = r.toFixed(2) + "px";
    el.style.borderRadius = (radius > 0 ? radius + r : 0).toFixed(2) + "px";
    return el;
  }

  function createGlowLayer(r, blurPx, opacity, radius, glowOuter) {
    const outer = document.createElement("div");
    outer.className = "matcha-neon-glow-layer";
    outer.style.inset = (-glowOuter).toFixed(2) + "px";
    outer.style.padding = glowOuter.toFixed(2) + "px";
    outer.style.borderRadius = (radius > 0 ? radius + glowOuter : 0).toFixed(2) + "px";
    outer.style.opacity = String(opacity);
    outer.style.filter = blurPx ? "blur(" + blurPx.toFixed(1) + "px)" : "none";
    outer.appendChild(createBand(r, glowOuter, radius));
    return outer;
  }

  function createGlowGroup(startLap, w, h) {
    const thick = Math.max(1, Math.min(10, CFG.thickness));
    const radius = CFG.radius;
    const amount = Math.max(0, Math.min(100, CFG.glow)) / 100;
    const glowOuter = Math.ceil(6 + MAX_GLOW_REACH + MAX_GLOW_BLUR * 2);

    const group = document.createElement("div");
    group.className = "matcha-neon-group";
    group.style.setProperty("--arc", buildArc(startLap, CFG.borderSize, w, h, CFG.color));

    if (amount > 0) {
      for (let i = 0; i < GLOW_LAYERS.length; i++) {
        const l = GLOW_LAYERS[i];
        const ringR = thick + amount * MAX_GLOW_REACH * l.reach;
        group.appendChild(createGlowLayer(ringR, l.blur, l.opacity, radius, glowOuter));
      }
    }

    for (let j = 0; j < EDGE_COPIES; j++) {
      const edge = document.createElement("div");
      edge.className = "matcha-neon-edge";
      edge.appendChild(createBand(thick, 0, radius));
      group.appendChild(edge);
    }

    return group;
  }

  const mounted = new Map();
  const reduceMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let rafId = 0;
  let lastNow = 0;

  function tick(now) {
    if (mounted.size === 0) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(tick);
    if (document.hidden || reduceMotion) {
      lastNow = now;
      return;
    }

    const dt = lastNow ? Math.min(0.05, Math.max(0, (now - lastNow) / 1000)) : 0;
    lastNow = now;

    const s = Math.max(0, Math.min(20, CFG.speed));
    if (s <= 0) return;

    const isStep = CFG.movement === "step";
    const beat = isStep
      ? SLOWEST_STEP + ((FASTEST_STEP - SLOWEST_STEP) * (s - 1)) / 19
      : (SLOWEST_CYCLE + ((FASTEST_CYCLE - SLOWEST_CYCLE) * (s - 1)) / 19) / 4;

    mounted.forEach(function (st, tab) {
      if (!tab.isConnected || !tab.classList.contains("active")) {
        unmountTab(tab);
        return;
      }

      st.stepT += dt / beat;
      while (st.stepT >= 1) {
        st.stepT -= 1;
        st.corner += 1;
      }

      const eased = isStep ? stepEase(Math.min(1, st.stepT * 2)) : glideEase(st.stepT);
      const fw = st.w > 0 ? st.w : 120;
      const fh = st.h > 0 ? st.h : 28;
      const from = cornerLap(st.corner, fw, fh);
      const to = cornerLap(st.corner + 1, fw, fh);
      const lap = from + (to - from) * eased;

      st.groupA.style.setProperty("--arc", buildArc(lap, CFG.borderSize, fw, fh, CFG.color));
      st.groupB.style.setProperty("--arc", buildArc(lap + 0.5, CFG.borderSize, fw, fh, CFG.color));
    });
  }

  function ensureLoop() {
    if (!rafId && mounted.size > 0) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function mountTab(tab) {
    if (mounted.has(tab)) return;

    const existing = tab.querySelector(":scope > .matcha-neon-tab-border");
    if (existing) existing.remove();

    const rect = tab.getBoundingClientRect();
    const w = rect.width || tab.offsetWidth || 120;
    const h = rect.height || tab.offsetHeight || 28;

    const root = document.createElement("div");
    root.className = "matcha-neon-tab-border";
    root.setAttribute("aria-hidden", "true");

    const groupA = createGlowGroup(0, w, h);
    const groupB = createGlowGroup(0.5, w, h);
    root.appendChild(groupA);
    root.appendChild(groupB);
    tab.appendChild(root);

    const state = {
      root: root,
      groupA: groupA,
      groupB: groupB,
      w: w,
      h: h,
      corner: 0,
      stepT: 0,
      ro: null,
    };

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(function () {
        const r = tab.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          state.w = r.width;
          state.h = r.height;
        }
      });
      ro.observe(tab);
      state.ro = ro;
    }

    mounted.set(tab, state);
    ensureLoop();
  }

  function unmountTab(tab) {
    const st = mounted.get(tab);
    if (!st) return;
    if (st.ro) st.ro.disconnect();
    if (st.root && st.root.parentNode) st.root.remove();
    mounted.delete(tab);
  }

  function syncActiveTabs() {
    const activeSet = new Set();
    const activeTabs = document.querySelectorAll(".monaco-workbench .part.editor .tabs-container > .tab.active");
    for (let i = 0; i < activeTabs.length; i++) {
      const tab = activeTabs[i];
      activeSet.add(tab);
      mountTab(tab);
    }
    mounted.forEach(function (_, tab) {
      if (!activeSet.has(tab) || !tab.isConnected) {
        unmountTab(tab);
      }
    });
  }

  let syncScheduled = false;
  function scheduleSync() {
    if (syncScheduled) return;
    syncScheduled = true;
    requestAnimationFrame(function () {
      syncScheduled = false;
      syncActiveTabs();
    });
  }

  function init() {
    if (!document.body) return;
    syncActiveTabs();
    const obs = new MutationObserver(scheduleSync);
    obs.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
