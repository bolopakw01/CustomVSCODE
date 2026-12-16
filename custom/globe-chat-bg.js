/* Globe — Originkit (Zero-dependency 2D Canvas 3D interactive port for Matcha Acid VS Code AI Chat) */
(function () {
  "use strict";

  const CFG = {
    speed: 2.0,                   // 0..10 (Originkit UI scale)
    smoothing: 8,                 // 0..10 (Originkit inertia & lerp smoothing)
    dragSpeed: 5,                 // 0..10 (Originkit drag sensitivity)
    direction: "left",            // "left" | "right"
    initialLatitude: 23,
    initialLongitude: -23,
    stopOnHover: true,            // Pause auto-spin while pointer is directly over the globe sphere
    showGrid: true,
    showOutline: true,
    gridSpacing: 15,
    dotSpacingDeg: 2.7,
    dotSize: 1.55,
    scaleRatio: 0.42,             // Radius as fraction of width (capped by height)
    verticalOffset: -0.09,        // Slightly above center, clear of the chat input box
    oceanFill: "rgba(10, 12, 16, 0.46)",
    rimColor: "rgba(184, 242, 90, 0.24)",
    rimHoverColor: "rgba(184, 242, 90, 0.48)",
    rimGlow: "rgba(184, 242, 90, 0.09)",
    rimHoverGlow: "rgba(184, 242, 90, 0.17)",
    gridColor: "rgba(184, 242, 90, 0.085)",
    outlineColor: "rgba(140, 224, 206, 0.24)",
    dotRgb: [184, 242, 90],       // Matcha Acid #B8F25A
    dotMinAlpha: 0.09,
    dotMaxAlpha: 0.46,
    backDotAlpha: 0.06,
    dataUrl:
      "https://raw.githubusercontent.com/martynafford/natural-earth-geojson/refs/heads/master/50m/physical/ne_50m_land.json",
    cacheKey: "matcha_originkit_globe_v1",
  };

  const DEG2RAD = Math.PI / 180;

  function mapLinear(v, inMin, inMax, outMin, outMax) {
    if (inMax === inMin) return outMin;
    return outMin + ((v - inMin) / (inMax - inMin)) * (outMax - outMin);
  }

  const smoothingN = Math.max(0, Math.min(1, CFG.smoothing / 10));
  const lerpFactor = smoothingN === 0 ? 1 : mapLinear(smoothingN, 0, 1, 0.4, 0.07);
  const velocityDecay = mapLinear(smoothingN, 0, 1, 0.72, 0.94);
  const dragSensitivity = mapLinear(Math.max(0, Math.min(10, CFG.dragSpeed)), 0, 10, 0.002, 0.016);

  function latLngToVec(lat, lng) {
    const la = lat * DEG2RAD;
    const lo = lng * DEG2RAD;
    const cLa = Math.cos(la);
    return [cLa * Math.sin(lo), Math.sin(la), cLa * Math.cos(lo)];
  }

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
      .catch(function () {})
      .finally(function () {
        sharedWorld.loading = false;
      });
  }

  const INTERACTIVE_BLOCK_SELECTOR = [
    "textarea",
    "input",
    "button",
    "a",
    "select",
    "[contenteditable='true']",
    ".monaco-editor",
    ".chat-input-container",
    ".monaco-action-bar",
    ".monaco-toolbar",
    ".scrollbar",
    ".slider",
    ".monaco-sash",
    ".chat-welcome-view-suggested-prompt",
    ".chat-tip-widget",
    ".rendered-markdown",
    ".interactive-result-code-block",
    ".pane-header",
  ].join(",");

  function isInteractiveChild(target) {
    if (!target || target.nodeType !== 1) return false;
    return !!(target.closest && target.closest(INTERACTIVE_BLOCK_SELECTOR));
  }

  const mounted = new Map();
  const reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Reusable buffers to eliminate per-frame array allocations (GC pressure)
  const backPts = [];
  const frontBuckets = [[], [], [], []];

  function appendPolylinePath(ctx, pts, sinY, cosY, sinX, cosX, cx, cy, R, camDist) {
    let penDown = false;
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
  }

  function getGlobeGeometry(st) {
    const cx = st.w * 0.5;
    const cy = st.h * (0.5 + CFG.verticalOffset);
    const R = Math.max(52, Math.min(st.w * CFG.scaleRatio, st.h * 0.30, 180));
    const camDist = 3.2;
    const projRimR = R * (camDist / Math.sqrt(camDist * camDist - 1));
    return { cx: cx, cy: cy, R: R, camDist: camDist, projRimR: projRimR };
  }

  function rebuildCachedGradients(st) {
    const g = getGlobeGeometry(st);
    st.geom = g;
    const h1 = st.ctx.createRadialGradient(g.cx, g.cy, g.projRimR * 0.62, g.cx, g.cy, g.projRimR * 1.26);
    h1.addColorStop(0, CFG.rimGlow);
    h1.addColorStop(1, "rgba(0, 0, 0, 0)");
    st.haloNormal = h1;

    const h2 = st.ctx.createRadialGradient(g.cx, g.cy, g.projRimR * 0.62, g.cx, g.cy, g.projRimR * 1.38);
    h2.addColorStop(0, CFG.rimHoverGlow);
    h2.addColorStop(1, "rgba(0, 0, 0, 0)");
    st.haloHover = h2;
  }

  function renderInstance(st) {
    const ctx = st.ctx;
    const W = st.w;
    const H = st.h;
    if (W < 40 || H < 40) return;
    if (!st.geom) rebuildCachedGradients(st);

    const dpr = st.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const g = st.geom;
    const cx = g.cx, cy = g.cy, R = g.R, camDist = g.camDist, projRimR = g.projRimR;
    const hi = st.hoverGlow;

    // Soft ambient Matcha halo behind globe (cached gradient)
    const haloR = projRimR * (hi > 0.3 ? 1.38 : 1.26);
    ctx.fillStyle = hi > 0.3 ? st.haloHover : st.haloNormal;
    ctx.beginPath();
    ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Translucent obsidian ocean sphere
    ctx.fillStyle = CFG.oceanFill;
    ctx.beginPath();
    ctx.arc(cx, cy, projRimR, 0, Math.PI * 2);
    ctx.fill();

    const rotY = st.rotY + st.parallaxY;
    const rotX = st.rotX + st.parallaxX;
    const sinY = Math.sin(rotY);
    const cosY = Math.cos(rotY);
    const sinX = Math.sin(rotX);
    const cosX = Math.cos(rotX);

    // Batched graticule grid (1 stroke call total)
    if (CFG.showGrid) {
      ctx.strokeStyle = CFG.gridColor;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      const gLines = sharedWorld.graticule;
      for (let i = 0; i < gLines.length; i++) {
        appendPolylinePath(ctx, gLines[i], sinY, cosY, sinX, cosX, cx, cy, R, camDist);
      }
      ctx.stroke();
    }

    // Batched continent outlines (1 stroke call total)
    if (CFG.showOutline && sharedWorld.outlines.length > 0) {
      ctx.strokeStyle = CFG.outlineColor;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      const oLines = sharedWorld.outlines;
      for (let i = 0; i < oLines.length; i++) {
        appendPolylinePath(ctx, oLines[i], sinY, cosY, sinX, cosX, cx, cy, R, camDist);
      }
      ctx.stroke();
    }

    // Single-pass dot projection (zero GC allocations + fast fillRect)
    const dots = sharedWorld.dots;
    const dr = CFG.dotRgb[0], dg = CFG.dotRgb[1], db = CFG.dotRgb[2];
    const baseDotR = Math.max(0.85, (R / 150) * CFG.dotSize);

    backPts.length = 0;
    frontBuckets[0].length = 0;
    frontBuckets[1].length = 0;
    frontBuckets[2].length = 0;
    frontBuckets[3].length = 0;

    for (let i = 0; i < dots.length; i++) {
      const v = dots[i];
      const rx = v[0] * cosY + v[2] * sinY;
      const rz1 = -v[0] * sinY + v[2] * cosY;
      const ry = v[1] * cosX - rz1 * sinX;
      const rz = v[1] * sinX + rz1 * cosX;
      const p = camDist / (camDist - rz);
      const sx = cx + rx * R * p;
      const sy = cy - ry * R * p;
      if (rz <= 0) {
        backPts.push(sx, sy);
      } else {
        const b = rz >= 0.75 ? 3 : (rz * 4) | 0;
        frontBuckets[b].push(sx, sy);
      }
    }

    if (backPts.length > 0) {
      const br = baseDotR * 0.65;
      const bd = br * 2;
      ctx.fillStyle = "rgba(" + dr + "," + dg + "," + db + "," + CFG.backDotAlpha + ")";
      for (let j = 0; j < backPts.length; j += 2) {
        ctx.fillRect(backPts[j] - br, backPts[j + 1] - br, bd, bd);
      }
    }

    const alphaBoost = hi * 0.14;
    for (let b = 0; b < 4; b++) {
      const list = frontBuckets[b];
      if (list.length === 0) continue;
      const t = (b + 0.6) / 4;
      const alpha = Math.min(0.82, CFG.dotMinAlpha + (CFG.dotMaxAlpha - CFG.dotMinAlpha) * t + alphaBoost * t);
      const rad = baseDotR * (0.75 + 0.35 * t);
      const diam = rad * 2;
      ctx.fillStyle = "rgba(" + dr + "," + dg + "," + db + "," + alpha.toFixed(3) + ")";
      for (let j = 0; j < list.length; j += 2) {
        ctx.fillRect(list[j] - rad, list[j + 1] - rad, diam, diam);
      }
    }

    // Crisp outer rim stroke (brightens smoothly on hover/drag)
    ctx.strokeStyle = hi > 0.3 ? CFG.rimHoverColor : CFG.rimColor;
    ctx.lineWidth = 1 + hi * 0.45;
    ctx.beginPath();
    ctx.arc(cx, cy, projRimR, 0, Math.PI * 2);
    ctx.stroke();
  }

  const IDLE_FRAME_MS = 1000 / 24; // 24fps ambient spin, ramps to 60fps on drag/hover
  let rafId = 0;
  let lastNow = 0;
  let lastDrawNow = 0;
  let windowFocused = typeof document.hasFocus === "function" ? document.hasFocus() : true;

  function hasActiveVisibleInstance() {
    let active = false;
    mounted.forEach(function (st) {
      if (st.visible && st.w >= 40 && st.h >= 40) active = true;
    });
    return active;
  }

  function tick(now) {
    if (mounted.size === 0 || document.hidden || !windowFocused || !hasActiveVisibleInstance()) {
      rafId = 0;
      lastNow = 0;
      return;
    }
    rafId = requestAnimationFrame(tick);

    // Check if any instance needs interactive 60fps
    let interactive = false;
    mounted.forEach(function (st) {
      if (st.isDragging || st.hoverSphere || Math.abs(st.velY) > 0.0005 || Math.abs(st.velX) > 0.0005) {
        interactive = true;
      }
    });

    if (!interactive && lastDrawNow && now - lastDrawNow < IDLE_FRAME_MS) {
      return;
    }

    const dt = lastNow ? Math.min(0.08, Math.max(0, (now - lastNow) / 1000)) : 0;
    lastNow = now;
    lastDrawNow = now;

    const dir = CFG.direction === "left" ? -1 : 1;
    const baseRadPerSec = (Math.max(0, Math.min(10, CFG.speed)) / 10) * 0.55;
    const frameScale = dt * 60;

    mounted.forEach(function (st, container) {
      if (!container.isConnected) {
        unmountContainer(container);
        return;
      }
      if (!st.visible || st.w < 40 || st.h < 40) return;

      // Self-heal only if canvas was detached
      if (st.canvas.parentNode !== container) {
        container.insertBefore(st.canvas, container.firstChild);
      }

      if (!st.isDragging) {
        if (!reduceMotion && baseRadPerSec > 0 && (!CFG.stopOnHover || !st.hoverSphere)) {
          st.targetRotY += dir * baseRadPerSec * dt;
        }
        if (Math.abs(st.velY) > 0.0004 || Math.abs(st.velX) > 0.0004) {
          st.targetRotY += st.velY * frameScale;
          st.targetRotX += st.velX * frameScale;
          st.targetRotX = Math.max(-1.45, Math.min(1.45, st.targetRotX));
          const decay = Math.pow(velocityDecay, frameScale);
          st.velY *= decay;
          st.velX *= decay;
        } else {
          st.velY = 0;
          st.velX = 0;
        }
      }

      const lf = 1 - Math.pow(1 - lerpFactor, Math.max(0.5, frameScale));
      st.rotY += (st.targetRotY - st.rotY) * lf;
      st.rotX += (st.targetRotX - st.rotX) * lf;
      st.rotX = Math.max(-1.45, Math.min(1.45, st.rotX));

      const pRate = 1 - Math.exp(-dt / 0.18);
      st.parallaxY += (st.targetParallaxY - st.parallaxY) * pRate;
      st.parallaxX += (st.targetParallaxX - st.parallaxX) * pRate;

      const glowTarget = st.isDragging || st.hoverSphere ? 1 : 0;
      st.hoverGlow += (glowTarget - st.hoverGlow) * (1 - Math.exp(-dt / 0.16));

      renderInstance(st);
    });
  }

  function ensureLoop() {
    if (!rafId && mounted.size > 0 && !document.hidden && windowFocused && hasActiveVisibleInstance()) {
      lastNow = performance.now();
      lastDrawNow = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  function mountContainer(container) {
    if (mounted.has(container)) {
      const existingSt = mounted.get(container);
      if (existingSt && (!existingSt.canvas.isConnected || existingSt.canvas.parentNode !== container)) {
        container.insertBefore(existingSt.canvas, container.firstChild);
      }
      return;
    }
    loadWorldOnce();

    const stale = container.querySelector(":scope > .matcha-globe-canvas");
    if (stale) stale.remove();

    const canvas = document.createElement("canvas");
    canvas.className = "matcha-globe-canvas";
    canvas.setAttribute("aria-hidden", "true");
    container.insertBefore(canvas, container.firstChild);

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove();
      return;
    }

    const initY = CFG.initialLongitude * DEG2RAD;
    const initX = CFG.initialLatitude * DEG2RAD;

    const st = {
      canvas: canvas,
      ctx: ctx,
      w: 0,
      h: 0,
      dpr: 1,
      visible: true,
      geom: null,
      haloNormal: null,
      haloHover: null,
      rotY: initY,
      rotX: initX,
      targetRotY: initY,
      targetRotX: initX,
      velY: 0,
      velX: 0,
      parallaxY: 0,
      parallaxX: 0,
      targetParallaxY: 0,
      targetParallaxX: 0,
      hoverSphere: false,
      hoverGlow: 0,
      isDragging: false,
      lastX: 0,
      lastY: 0,
      ro: null,
      io: null,
      resize: null,
      onPointerMove: null,
      onPointerLeave: null,
      onPointerDown: null,
      onWindowMove: null,
      onWindowUp: null,
    };

    st.resize = function () {
      const nw = Math.round(container.clientWidth || container.offsetWidth || 0);
      const nh = Math.round(container.clientHeight || container.offsetHeight || 0);
      const ndpr = Math.min(1.5, window.devicePixelRatio || 1);
      if (nw === st.w && nh === st.h && ndpr === st.dpr) return;
      st.w = nw;
      st.h = nh;
      st.dpr = ndpr;
      canvas.width = Math.max(1, Math.round(st.w * st.dpr));
      canvas.height = Math.max(1, Math.round(st.h * st.dpr));
      if (st.w >= 40 && st.h >= 40) {
        rebuildCachedGradients(st);
        renderInstance(st);
        ensureLoop();
      }
    };
    st.resize();

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(st.resize);
      ro.observe(container);
      st.ro = ro;
    }

    if (typeof IntersectionObserver !== "undefined") {
      const io = new IntersectionObserver(function (entries) {
        st.visible = Boolean(entries[0] && entries[0].isIntersecting);
        if (st.visible) ensureLoop();
      }, { threshold: 0.01 });
      io.observe(container);
      st.io = io;
    }

    st.onPointerMove = function (e) {
      if (st.w < 40 || st.h < 40) return;
      const rect = container.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const g = getGlobeGeometry(st);
      const dist = Math.hypot(mx - g.cx, my - g.cy);
      st.hoverSphere = dist <= g.projRimR;

      // Subtle interactive magnetic tilt toward pointer
      const nx = Math.max(-1, Math.min(1, (mx - g.cx) / (st.w * 0.5 || 1)));
      const ny = Math.max(-1, Math.min(1, (my - g.cy) / (st.h * 0.5 || 1)));
      st.targetParallaxY = nx * 0.22;
      st.targetParallaxX = ny * 0.16;
    };

    st.onPointerLeave = function () {
      st.hoverSphere = false;
      st.targetParallaxY = 0;
      st.targetParallaxX = 0;
    };

    st.onWindowMove = function (e) {
      if (!st.isDragging) return;
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      st.targetRotY += dx * dragSensitivity;
      st.targetRotX = Math.max(-1.45, Math.min(1.45, st.targetRotX + dy * dragSensitivity));
      st.velY = dx * dragSensitivity * 0.35;
      st.velX = dy * dragSensitivity * 0.35;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
    };

    st.onWindowUp = function () {
      if (!st.isDragging) return;
      st.isDragging = false;
      window.removeEventListener("pointermove", st.onWindowMove);
      window.removeEventListener("pointerup", st.onWindowUp);
      window.removeEventListener("pointercancel", st.onWindowUp);
    };

    st.onPointerDown = function (e) {
      if (e.button !== 0) return;
      if (isInteractiveChild(e.target)) return;
      st.isDragging = true;
      st.velY = 0;
      st.velX = 0;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      window.addEventListener("pointermove", st.onWindowMove, { passive: true });
      window.addEventListener("pointerup", st.onWindowUp, { passive: true });
      window.addEventListener("pointercancel", st.onWindowUp, { passive: true });
    };

    container.addEventListener("pointermove", st.onPointerMove, { passive: true });
    container.addEventListener("pointerleave", st.onPointerLeave, { passive: true });
    container.addEventListener("pointerdown", st.onPointerDown, { passive: true });

    mounted.set(container, st);
    ensureLoop();
  }

  function unmountContainer(container) {
    const st = mounted.get(container);
    if (!st) return;
    if (st.ro) st.ro.disconnect();
    if (st.io) st.io.disconnect();
    if (st.onPointerMove) container.removeEventListener("pointermove", st.onPointerMove);
    if (st.onPointerLeave) container.removeEventListener("pointerleave", st.onPointerLeave);
    if (st.onPointerDown) container.removeEventListener("pointerdown", st.onPointerDown);
    if (st.onWindowMove) window.removeEventListener("pointermove", st.onWindowMove);
    if (st.onWindowUp) {
      window.removeEventListener("pointerup", st.onWindowUp);
      window.removeEventListener("pointercancel", st.onWindowUp);
    }
    if (st.canvas && st.canvas.parentNode) st.canvas.remove();
    mounted.delete(container);
  }

  function syncChatContainers() {
    const found = new Set();

    // Always mount on Secondary Side Bar content (keeps globe persistent across Tips, Welcome, Find Agent, and Chat)
    const auxContents = document.querySelectorAll(".monaco-workbench .part.auxiliarybar > .content");
    for (let i = 0; i < auxContents.length; i++) {
      const aux = auxContents[i];
      found.add(aux);
      mountContainer(aux);
    }

    // Fallback target: Chat opened as an Editor tab or standalone Sessions window (not inside auxiliarybar)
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

  let syncTimer = 0;
  function scheduleSync() {
    if (syncTimer) return;
    syncTimer = setTimeout(function () {
      syncTimer = 0;
      syncChatContainers();
    }, 250);
  }

  let auxObs = null;
  let auxObservedEl = null;

  function attachScopedObserver() {
    const aux = document.querySelector(".monaco-workbench .part.auxiliarybar");
    if (aux && aux !== auxObservedEl) {
      if (auxObs) auxObs.disconnect();
      auxObservedEl = aux;
      auxObs = new MutationObserver(scheduleSync);
      auxObs.observe(aux, { childList: true, subtree: true });
      syncChatContainers();
      return true;
    }
    syncChatContainers();
    return Boolean(auxObservedEl);
  }

  function init() {
    if (!document.body) return;
    window.addEventListener("focus", function () { windowFocused = true; ensureLoop(); }, { passive: true });
    window.addEventListener("blur", function () { windowFocused = false; }, { passive: true });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) ensureLoop();
    }, { passive: true });

    if (!attachScopedObserver()) {
      const bootTimer = setInterval(function () {
        if (attachScopedObserver()) clearInterval(bootTimer);
      }, 800);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
