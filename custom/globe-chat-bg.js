/* Globe — Originkit (Zero-dependency 2D Canvas 3D port for Matcha Acid VS Code AI Chat background) */
(function () {
  "use strict";

  const CFG = {
    speed: 2.0,                   // 0..10 (Originkit UI scale)
    direction: "left",            // "left" | "right"
    initialLatitude: 23,
    initialLongitude: -23,
    stopOnHover: false,           // Keep gentle motion while reading chat; slows on hover instead
    hoverSpeedFactor: 0.25,
    showGrid: true,
    showOutline: true,
    gridSpacing: 15,
    dotSpacingDeg: 2.7,
    dotSize: 1.55,
    scaleRatio: 0.42,             // Radius as fraction of width (capped by height)
    verticalOffset: 0,            // Locked dead-center of the AI Chat panel
    oceanFill: "rgba(10, 12, 16, 0.46)",
    rimColor: "rgba(184, 242, 90, 0.24)",
    rimGlow: "rgba(184, 242, 90, 0.08)",
    gridColor: "rgba(184, 242, 90, 0.085)",
    outlineColor: "rgba(140, 224, 206, 0.22)",
    dotRgb: [184, 242, 90],       // Matcha Acid #B8F25A
    dotMinAlpha: 0.08,
    dotMaxAlpha: 0.44,
    backDotAlpha: 0.055,
    dataUrl:
      "https://raw.githubusercontent.com/martynafford/natural-earth-geojson/refs/heads/master/50m/physical/ne_50m_land.json",
    cacheKey: "matcha_originkit_globe_v1",
  };

  const DEG2RAD = Math.PI / 180;

  function latLngToVec(lat, lng) {
    const la = lat * DEG2RAD;
    const lo = lng * DEG2RAD;
    const cLa = Math.cos(la);
    return [cLa * Math.sin(lo), Math.sin(la), cLa * Math.cos(lo)];
  }

  // Build graticule polylines (15 deg spacing)
  function buildGraticule() {
    const lines = [];
    const step = CFG.gridSpacing;
    for (let lat = -75; lat <= 75; lat += step) {
      const pts = [];
      for (let lng = -180; lng <= 180; lng += 6) {
        pts.push(latLngToVec(lat, lng));
      }
      lines.push(pts);
    }
    for (let lng = -180; lng < 180; lng += step) {
      const pts = [];
      for (let lat = -84; lat <= 84; lat += 6) {
        pts.push(latLngToVec(lat, lng));
      }
      lines.push(pts);
    }
    return lines;
  }

  // Fallback dots on sphere while GeoJSON loads or if offline on first launch
  function buildFallbackDots() {
    const dots = [];
    for (let lat = -75; lat <= 75; lat += 7.5) {
      const cosLat = Math.cos(Math.abs(lat) * DEG2RAD);
      const lngStep = cosLat > 0.1 ? 7.5 / Math.max(0.3, cosLat) : 360;
      for (let lng = -180; lng < 180; lng += lngStep) {
        dots.push(latLngToVec(lat, lng));
      }
    }
    return dots;
  }

  function rasterizeAndSample(geojson) {
    const W = 720;
    const H = 360;
    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const octx = off.getContext("2d", { willReadFrequently: true });
    if (!octx) return { dots: buildFallbackDots(), outlines: [] };

    octx.fillStyle = "#000";
    octx.fillRect(0, 0, W, H);
    octx.fillStyle = "#fff";

    const outlines = [];

    function traceRing(ring, collectOutline) {
      if (!ring || ring.length < 2) return;
      octx.moveTo(((ring[0][0] + 180) / 360) * W, ((90 - ring[0][1]) / 180) * H);
      for (let i = 1; i < ring.length; i++) {
        octx.lineTo(((ring[i][0] + 180) / 360) * W, ((90 - ring[i][1]) / 180) * H);
      }
      octx.closePath();

      if (collectOutline && CFG.showOutline && ring.length >= 4) {
        const stride = ring.length > 60 ? 4 : ring.length > 20 ? 2 : 1;
        const pts = [];
        for (let i = 0; i < ring.length; i += stride) {
          pts.push(latLngToVec(ring[i][1], ring[i][0]));
        }
        const last = ring[ring.length - 1];
        pts.push(latLngToVec(last[1], last[0]));
        if (pts.length >= 3) outlines.push(pts);
      }
    }

    const features = Array.isArray(geojson && geojson.features) ? geojson.features : [];
    octx.beginPath();
    for (let f = 0; f < features.length; f++) {
      const geom = features[f] && features[f].geometry;
      if (!geom || !geom.coordinates) continue;
      if (geom.type === "Polygon") {
        for (let r = 0; r < geom.coordinates.length; r++) {
          traceRing(geom.coordinates[r], r === 0);
        }
      } else if (geom.type === "MultiPolygon") {
        for (let p = 0; p < geom.coordinates.length; p++) {
          const poly = geom.coordinates[p];
          for (let r = 0; r < poly.length; r++) {
            traceRing(poly[r], r === 0);
          }
        }
      }
    }
    octx.fill("evenodd");

    const pixels = octx.getImageData(0, 0, W, H).data;
    function isOnLand(lng, lat) {
      let x = Math.round(((lng + 180) / 360) * W) % W;
      if (x < 0) x += W;
      let y = Math.round(((90 - lat) / 180) * H);
      if (y < 0) y = 0;
      if (y >= H) y = H - 1;
      return pixels[(y * W + x) * 4] > 128;
    }

    const dots = [];
    const baseStep = CFG.dotSpacingDeg;
    for (let lat = -84; lat <= 84; lat += baseStep) {
      const cosLat = Math.cos(Math.abs(lat) * DEG2RAD);
      const lngStep = cosLat > 0.05 ? baseStep / Math.max(0.28, cosLat) : 360;
      for (let lng = -180; lng < 180; lng += lngStep) {
        if (isOnLand(lng, lat)) {
          dots.push(latLngToVec(lat, lng));
        }
      }
    }

    return { dots: dots.length > 50 ? dots : buildFallbackDots(), outlines: outlines };
  }

  function packFloatList(vecList) {
    const arr = new Array(vecList.length * 3);
    for (let i = 0; i < vecList.length; i++) {
      arr[i * 3] = Math.round(vecList[i][0] * 1000);
      arr[i * 3 + 1] = Math.round(vecList[i][1] * 1000);
      arr[i * 3 + 2] = Math.round(vecList[i][2] * 1000);
    }
    return arr;
  }

  function unpackFloatList(flat) {
    const out = [];
    for (let i = 0; i < flat.length; i += 3) {
      out.push([flat[i] / 1000, flat[i + 1] / 1000, flat[i + 2] / 1000]);
    }
    return out;
  }

  const sharedWorld = {
    graticule: buildGraticule(),
    dots: buildFallbackDots(),
    outlines: [],
    loaded: false,
    loading: false,
  };

  function loadWorldOnce() {
    if (sharedWorld.loaded || sharedWorld.loading) return;
    sharedWorld.loading = true;

    try {
      const cached = window.localStorage && window.localStorage.getItem(CFG.cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.d) && parsed.d.length > 150) {
          sharedWorld.dots = unpackFloatList(parsed.d);
          sharedWorld.outlines = Array.isArray(parsed.o) ? parsed.o.map(unpackFloatList) : [];
          sharedWorld.loaded = true;
          sharedWorld.loading = false;
          return;
        }
      }
    } catch (_) {}

    if (typeof fetch !== "function") {
      sharedWorld.loading = false;
      return;
    }

    fetch(CFG.dataUrl)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (geojson) {
        const res = rasterizeAndSample(geojson);
        sharedWorld.dots = res.dots;
        sharedWorld.outlines = res.outlines;
        sharedWorld.loaded = true;
        try {
          if (window.localStorage) {
            window.localStorage.setItem(
              CFG.cacheKey,
              JSON.stringify({
                d: packFloatList(res.dots),
                o: res.outlines.map(packFloatList),
              })
            );
          }
        } catch (_) {}
      })
      .catch(function () {
        // Keep fallback sphere grid & dots gracefully when offline
      })
      .finally(function () {
        sharedWorld.loading = false;
      });
  }

  const mounted = new Map();
  const reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function drawPolyline(ctx, pts, sinY, cosY, sinX, cosX, cx, cy, R, camDist) {
    let penDown = false;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const v = pts[i];
      const rx = v[0] * cosY + v[2] * sinY;
      const rz1 = -v[0] * sinY + v[2] * cosY;
      const ry = v[1] * cosX - rz1 * sinX;
      const rz = v[1] * sinX + rz1 * cosX;

      if (rz > -0.02) {
        const p = camDist / (camDist - rz);
        const sx = cx + rx * R * p;
        const sy = cy - ry * R * p;
        if (!penDown) {
          ctx.moveTo(sx, sy);
          penDown = true;
        } else {
          ctx.lineTo(sx, sy);
        }
      } else {
        penDown = false;
      }
    }
    ctx.stroke();
  }

  function renderInstance(st) {
    const ctx = st.ctx;
    const W = st.w;
    const H = st.h;
    if (W < 40 || H < 40) return;

    const dpr = st.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const cx = W * 0.5;
    const cy = H * (0.5 + CFG.verticalOffset);
    const R = Math.max(52, Math.min(W * CFG.scaleRatio, H * 0.30, 180));
    const camDist = 3.2;
    const projRimR = R * (camDist / Math.sqrt(camDist * camDist - 1));

    // Soft ambient Matcha halo behind globe
    const halo = ctx.createRadialGradient(cx, cy, projRimR * 0.65, cx, cy, projRimR * 1.28);
    halo.addColorStop(0, CFG.rimGlow);
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, projRimR * 1.28, 0, Math.PI * 2);
    ctx.fill();

    // Translucent obsidian ocean sphere
    ctx.fillStyle = CFG.oceanFill;
    ctx.beginPath();
    ctx.arc(cx, cy, projRimR, 0, Math.PI * 2);
    ctx.fill();

    const sinY = Math.sin(st.rotY);
    const cosY = Math.cos(st.rotY);
    const sinX = Math.sin(st.rotX);
    const cosX = Math.cos(st.rotX);

    // Subtle graticule grid
    if (CFG.showGrid) {
      ctx.strokeStyle = CFG.gridColor;
      ctx.lineWidth = 0.75;
      const gLines = sharedWorld.graticule;
      for (let i = 0; i < gLines.length; i++) {
        drawPolyline(ctx, gLines[i], sinY, cosY, sinX, cosX, cx, cy, R, camDist);
      }
    }

    // Continent outlines
    if (CFG.showOutline && sharedWorld.outlines.length > 0) {
      ctx.strokeStyle = CFG.outlineColor;
      ctx.lineWidth = 0.85;
      const oLines = sharedWorld.outlines;
      for (let i = 0; i < oLines.length; i++) {
        drawPolyline(ctx, oLines[i], sinY, cosY, sinX, cosX, cx, cy, R, camDist);
      }
    }

    // Dotted continents (back hemisphere faint + front hemisphere depth-shaded)
    const dots = sharedWorld.dots;
    const dr = CFG.dotRgb[0], dg = CFG.dotRgb[1], db = CFG.dotRgb[2];
    const baseDotR = Math.max(0.85, (R / 150) * CFG.dotSize);

    // Back-hemisphere ghost dots for true 3D glass-sphere depth
    ctx.fillStyle = "rgba(" + dr + "," + dg + "," + db + "," + CFG.backDotAlpha + ")";
    ctx.beginPath();
    for (let i = 0; i < dots.length; i++) {
      const v = dots[i];
      const rx = v[0] * cosY + v[2] * sinY;
      const rz1 = -v[0] * sinY + v[2] * cosY;
      const ry = v[1] * cosX - rz1 * sinX;
      const rz = v[1] * sinX + rz1 * cosX;
      if (rz <= 0) {
        const p = camDist / (camDist - rz);
        const sx = cx + rx * R * p;
        const sy = cy - ry * R * p;
        ctx.moveTo(sx + baseDotR * 0.65, sy);
        ctx.arc(sx, sy, baseDotR * 0.65, 0, Math.PI * 2);
      }
    }
    ctx.fill();

    // Front-hemisphere dots bucketed into 4 depth bands for ultra-fast batching
    const buckets = [[], [], [], []];
    for (let i = 0; i < dots.length; i++) {
      const v = dots[i];
      const rx = v[0] * cosY + v[2] * sinY;
      const rz1 = -v[0] * sinY + v[2] * cosY;
      const ry = v[1] * cosX - rz1 * sinX;
      const rz = v[1] * sinX + rz1 * cosX;
      if (rz > 0) {
        const p = camDist / (camDist - rz);
        const sx = cx + rx * R * p;
        const sy = cy - ry * R * p;
        const b = Math.min(3, Math.floor(rz * 4));
        buckets[b].push(sx, sy);
      }
    }
    for (let b = 0; b < 4; b++) {
      const list = buckets[b];
      if (list.length === 0) continue;
      const t = (b + 0.6) / 4;
      const alpha = CFG.dotMinAlpha + (CFG.dotMaxAlpha - CFG.dotMinAlpha) * t;
      const rad = baseDotR * (0.75 + 0.35 * t);
      ctx.fillStyle = "rgba(" + dr + "," + dg + "," + db + "," + alpha.toFixed(3) + ")";
      ctx.beginPath();
      for (let j = 0; j < list.length; j += 2) {
        const sx = list[j], sy = list[j + 1];
        ctx.moveTo(sx + rad, sy);
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // Crisp outer rim stroke
    ctx.strokeStyle = CFG.rimColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, projRimR, 0, Math.PI * 2);
    ctx.stroke();
  }

  let rafId = 0;
  let lastNow = 0;

  function tick(now) {
    if (mounted.size === 0) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(tick);
    if (document.hidden) {
      lastNow = now;
      return;
    }

    const dt = lastNow ? Math.min(0.05, Math.max(0, (now - lastNow) / 1000)) : 0;
    lastNow = now;

    const dir = CFG.direction === "left" ? -1 : 1;
    const baseRadPerSec = (Math.max(0, Math.min(10, CFG.speed)) / 10) * 0.55;

    mounted.forEach(function (st, container) {
      if (!container.isConnected) {
        unmountContainer(container);
        return;
      }
      if (!reduceMotion && baseRadPerSec > 0) {
        const mult = st.hovering ? (CFG.stopOnHover ? 0 : CFG.hoverSpeedFactor) : 1;
        st.curMult += (mult - st.curMult) * (1 - Math.exp(-dt / 0.2));
        st.rotY += dir * baseRadPerSec * st.curMult * dt;
      }
      renderInstance(st);
    });
  }

  function ensureLoop() {
    if (!rafId && mounted.size > 0) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function mountContainer(container) {
    if (mounted.has(container)) return;
    loadWorldOnce();

    const existing = container.querySelector(":scope > .matcha-globe-canvas");
    if (existing) existing.remove();

    const canvas = document.createElement("canvas");
    canvas.className = "matcha-globe-canvas";
    canvas.setAttribute("aria-hidden", "true");
    container.insertBefore(canvas, container.firstChild);

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove();
      return;
    }

    const st = {
      canvas: canvas,
      ctx: ctx,
      w: 0,
      h: 0,
      dpr: 1,
      rotY: CFG.initialLongitude * DEG2RAD,
      rotX: CFG.initialLatitude * DEG2RAD,
      hovering: false,
      curMult: 1,
      ro: null,
      onEnter: null,
      onLeave: null,
    };

    function resize() {
      const nw = Math.round(container.clientWidth || container.offsetWidth || 0);
      const nh = Math.round(container.clientHeight || container.offsetHeight || 0);
      const ndpr = Math.min(2, window.devicePixelRatio || 1);
      if (nw === st.w && nh === st.h && ndpr === st.dpr) return;
      st.w = nw;
      st.h = nh;
      st.dpr = ndpr;
      canvas.width = Math.max(1, Math.round(st.w * st.dpr));
      canvas.height = Math.max(1, Math.round(st.h * st.dpr));
      renderInstance(st);
    }
    resize();

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(resize);
      ro.observe(container);
      st.ro = ro;
    }

    st.onEnter = function () {
      st.hovering = true;
    };
    st.onLeave = function () {
      st.hovering = false;
    };
    container.addEventListener("pointerenter", st.onEnter, { passive: true });
    container.addEventListener("pointerleave", st.onLeave, { passive: true });

    mounted.set(container, st);
    ensureLoop();
  }

  function unmountContainer(container) {
    const st = mounted.get(container);
    if (!st) return;
    if (st.ro) st.ro.disconnect();
    if (st.onEnter) container.removeEventListener("pointerenter", st.onEnter);
    if (st.onLeave) container.removeEventListener("pointerleave", st.onLeave);
    if (st.canvas && st.canvas.parentNode) st.canvas.remove();
    mounted.delete(container);
  }

  function syncChatContainers() {
    const found = new Set();

    // Primary target: fixed-height Secondary Side Bar content (AI Chat panel)
    const auxContents = document.querySelectorAll(".monaco-workbench .part.auxiliarybar > .content");
    for (let i = 0; i < auxContents.length; i++) {
      const aux = auxContents[i];
      if (aux.querySelector(".interactive-session, .chat-view-welcome")) {
        found.add(aux);
        mountContainer(aux);
      }
    }

    // Fallback target: Chat opened as an Editor tab or standalone Sessions view (not inside auxiliarybar)
    const sessions = document.querySelectorAll(".monaco-workbench .interactive-session");
    for (let i = 0; i < sessions.length; i++) {
      const el = sessions[i];
      if (el.closest(".part.auxiliarybar")) continue;
      found.add(el);
      mountContainer(el);
    }

    mounted.forEach(function (_, el) {
      if (!found.has(el) || !el.isConnected) {
        unmountContainer(el);
      }
    });
  }

  let syncScheduled = false;
  function scheduleSync() {
    if (syncScheduled) return;
    syncScheduled = true;
    requestAnimationFrame(function () {
      syncScheduled = false;
      syncChatContainers();
    });
  }

  function init() {
    if (!document.body) return;
    syncChatContainers();
    const obs = new MutationObserver(scheduleSync);
    obs.observe(document.body, {
      subtree: true,
      childList: true,
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
