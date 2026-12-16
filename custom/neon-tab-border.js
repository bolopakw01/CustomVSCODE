/* Glow Border — Originkit (Vanilla JS port for Matcha Acid active editor tabs) */
(function () {
  "use strict";

  const CFG = {
    mode: "standard",          // "standard" | "multi"
    direction: "clockwise",    // "clockwise" | "anti-clockwise"
    speed: 12,
    hoverMultiplier: 4,
    glowColor: "#B8F25A",
    tailColor: "rgba(184, 242, 90, 0.42)",
    baseColor: "rgba(184, 242, 90, 0.08)",
    tailLength: 60,
    dualTails: true,
    borderWidth: 1.8,
    radiusPx: 8,
    rainbowColors: [
      "#EF4444",
      "#F97316",
      "#EAB308",
      "#22C55E",
      "#3B82F6",
      "#6366F1",
      "#A855F7",
    ],
  };

  function buildGradient() {
    if (CFG.mode === "multi") {
      return (
        "conic-gradient(from 0deg at 50% 50%, " +
        CFG.rainbowColors.join(", ") +
        ", " +
        CFG.rainbowColors[0] +
        ")"
      );
    }

    const span = CFG.dualTails ? 180 : 360;
    const l = Math.max(1, (Math.max(0, Math.min(100, CFG.tailLength)) / 100) * span * 0.94);
    const tip = Math.max(6, l * 0.35);
    const decay = Math.max(8, l * 0.3);

    function comet(end) {
      return [
        CFG.glowColor + " " + end + "deg",
        CFG.tailColor + " " + (end + decay) + "deg",
        CFG.baseColor + " " + (end + decay * 2) + "deg",
        CFG.baseColor + " " + (end + span - l) + "deg",
        CFG.tailColor + " " + (end + span - tip) + "deg",
      ].join(", ");
    }

    const stops = CFG.dualTails
      ? comet(0) + ", " + comet(180) + ", " + CFG.glowColor + " 360deg"
      : comet(0) + ", " + CFG.glowColor + " 360deg";

    return "conic-gradient(from 0deg at 50% 50%, " + stops + ")";
  }

  const GRADIENT = buildGradient();
  const mounted = new Map();
  const reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let rafId = 0;
  let lastNow = 0;

  function sizeLayer(st, w, h) {
    const fw = w > 0 ? w : 120;
    const fh = h > 0 ? h : 28;
    const size = Math.ceil(Math.hypot(fw, fh)) + 24;
    st.layer.style.width = size + "px";
    st.layer.style.height = size + "px";
    st.layer.style.top = "calc(50% - " + size / 2 + "px)";
    st.layer.style.left = "calc(50% - " + size / 2 + "px)";
  }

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

    const flip = CFG.direction === "clockwise" ? 1 : -1;

    mounted.forEach(function (st, tab) {
      if (!tab.isConnected || !tab.classList.contains("active")) {
        unmountTab(tab);
        return;
      }

      st.boost += (st.boostTarget - st.boost) * (1 - Math.exp(-dt / 0.12));
      st.rotation = (st.rotation + CFG.speed * 3.6 * st.boost * dt) % 360;
      st.layer.style.transform = "scaleX(" + flip + ") rotate(" + st.rotation.toFixed(2) + "deg)";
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

    const host = document.createElement("div");
    host.className = "matcha-neon-tab-border";
    host.setAttribute("aria-hidden", "true");
    host.style.padding = Math.max(0, CFG.borderWidth) + "px";
    host.style.borderRadius = CFG.radiusPx + "px";

    const layer = document.createElement("div");
    layer.className = "matcha-glow-layer";
    layer.style.background = GRADIENT;
    host.appendChild(layer);
    tab.appendChild(host);

    const state = {
      host: host,
      layer: layer,
      boost: 1,
      boostTarget: 1,
      rotation: 0,
      ro: null,
      onEnter: null,
      onLeave: null,
    };

    sizeLayer(state, tab.clientWidth || tab.offsetWidth, tab.clientHeight || tab.offsetHeight);

    state.onEnter = function () {
      state.boostTarget = CFG.hoverMultiplier;
    };
    state.onLeave = function () {
      state.boostTarget = 1;
    };
    tab.addEventListener("pointerenter", state.onEnter, { passive: true });
    tab.addEventListener("pointerleave", state.onLeave, { passive: true });

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(function (entries) {
        const cr = entries[0] && entries[0].contentRect;
        sizeLayer(state, cr ? cr.width : tab.clientWidth, cr ? cr.height : tab.clientHeight);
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
    if (st.onEnter) tab.removeEventListener("pointerenter", st.onEnter);
    if (st.onLeave) tab.removeEventListener("pointerleave", st.onLeave);
    if (st.host && st.host.parentNode) st.host.remove();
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
