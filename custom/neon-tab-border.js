/* Glow Border — Originkit (Zero-rAF Web Animations API port for Matcha Acid active editor tabs) */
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
  const CYCLE_MS = Math.round((360 / Math.max(1, CFG.speed * 3.6)) * 1000);
  const FLIP = CFG.direction === "clockwise" ? 1 : -1;
  const mounted = new Map();
  const reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let windowFocused = typeof document.hasFocus === "function" ? document.hasFocus() : true;

  function updatePlayState() {
    const shouldRun = !reduceMotion && !document.hidden && windowFocused;
    mounted.forEach(function (st) {
      if (!st.anim) return;
      if (shouldRun) {
        if (st.anim.playState === "paused") st.anim.play();
      } else {
        if (st.anim.playState === "running") st.anim.pause();
      }
    });
  }

  function sizeLayer(st, w, h) {
    const fw = w > 0 ? w : 120;
    const fh = h > 0 ? h : 28;
    const size = Math.ceil(Math.hypot(fw, fh)) + 24;
    if (st.size === size) return;
    st.size = size;
    st.layer.style.width = size + "px";
    st.layer.style.height = size + "px";
    st.layer.style.top = "calc(50% - " + size / 2 + "px)";
    st.layer.style.left = "calc(50% - " + size / 2 + "px)";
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

    // Run rotation 100% on GPU compositor thread via Web Animations API (0 JS rAF overhead)
    let anim = null;
    if (!reduceMotion && typeof layer.animate === "function") {
      anim = layer.animate(
        [
          { transform: "scaleX(" + FLIP + ") rotate(0deg)" },
          { transform: "scaleX(" + FLIP + ") rotate(360deg)" },
        ],
        {
          duration: CYCLE_MS,
          iterations: Infinity,
          easing: "linear",
        }
      );
      if (document.hidden || !windowFocused) anim.pause();
    }

    const state = {
      host: host,
      layer: layer,
      anim: anim,
      size: 0,
      ro: null,
      onEnter: null,
      onLeave: null,
    };

    sizeLayer(state, tab.clientWidth || tab.offsetWidth, tab.clientHeight || tab.offsetHeight);

    state.onEnter = function () {
      if (state.anim) state.anim.playbackRate = CFG.hoverMultiplier;
    };
    state.onLeave = function () {
      if (state.anim) state.anim.playbackRate = 1;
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
  }

  function unmountTab(tab) {
    const st = mounted.get(tab);
    if (!st) return;
    if (st.anim) st.anim.cancel();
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

  let syncTimer = 0;
  function scheduleSync() {
    if (syncTimer) return;
    syncTimer = setTimeout(function () {
      syncTimer = 0;
      syncActiveTabs();
    }, 60);
  }

  let editorRoot = null;
  let editorObs = null;

  function attachEditorObserver() {
    const ed = document.querySelector(".monaco-workbench .part.editor");
    if (!ed || ed === editorRoot) return !!editorRoot;
    if (editorObs) editorObs.disconnect();
    editorRoot = ed;
    editorObs = new MutationObserver(function (mutations) {
      for (let i = 0; i < mutations.length; i++) {
        const t = mutations[i].target;
        if (t && t.nodeType === 1) {
          if (
            t.classList.contains("tab") ||
            t.classList.contains("tabs-container") ||
            t.classList.contains("title") ||
            t.classList.contains("editor-group-container")
          ) {
            scheduleSync();
            return;
          }
        }
      }
    });
    editorObs.observe(editorRoot, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class"],
    });
    syncActiveTabs();
    return true;
  }

  function init() {
    if (!document.body) return;
    window.addEventListener("focus", function () { windowFocused = true; updatePlayState(); }, { passive: true });
    window.addEventListener("blur", function () { windowFocused = false; updatePlayState(); }, { passive: true });
    document.addEventListener("visibilitychange", updatePlayState, { passive: true });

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
