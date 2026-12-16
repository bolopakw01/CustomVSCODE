/* Originkit Per-Letter Flicker Text (Titlebar) + Scramble Text (Opened File Tabs) */
(function () {
  "use strict";

  const GLITCH_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const GLITCH_LOWER = "abcdefghijklmnopqrstuvwxyz";

  function clearChildren(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  /* ========================================================================
     Module A: Per-Letter Originkit Flicker Text (Top Titlebar ONLY)
     ======================================================================== */
  const TITLE_BURST_MS = 2000;
  const TITLE_REST_MS = 4000; // Calm rest between bursts
  const TITLE_FLICKER_OPACITY = "0.30";

  let titleTarget = null;
  let titleSpans = [];
  let titleNonSpace = [];
  let titleMutating = false;
  let titleTimers = [];
  let titleLoopTimer = null;
  let titleHoverBusy = false;

  function clearTitleTimers() {
    for (let i = 0; i < titleTimers.length; i++) clearTimeout(titleTimers[i]);
    titleTimers = [];
  }

  function resetTitleSpans() {
    for (let i = 0; i < titleSpans.length; i++) {
      const s = titleSpans[i];
      s.style.opacity = "1";
      s.style.color = "";
      s.style.webkitTextStroke = "";
    }
  }

  function isVisible(el) {
    return !!(el && el.isConnected && el.getClientRects && el.getClientRects().length > 0);
  }

  function findTitleTarget() {
    const folderName = document.querySelector(".monaco-workbench .part.titlebar .agent-status-label .folder-location-name");
    if (isVisible(folderName) && folderName.textContent && folderName.textContent.trim().length > 0) {
      return folderName;
    }
    const agentLbl = document.querySelector(".monaco-workbench .part.titlebar .agent-status-label");
    if (isVisible(agentLbl) && !agentLbl.querySelector(".folder-location-group, .folder-location-icon") && agentLbl.textContent && agentLbl.textContent.trim().length > 0) {
      return agentLbl;
    }
    const agentTitle = document.querySelector(".monaco-workbench .part.titlebar .agent-status-title");
    if (isVisible(agentTitle) && agentTitle.textContent && agentTitle.textContent.trim().length > 0) {
      return agentTitle;
    }
    const searchLbl = document.querySelector(".monaco-workbench .part.titlebar .window-title .search-label");
    if (isVisible(searchLbl) && searchLbl.textContent && searchLbl.textContent.trim().length > 0) {
      return searchLbl;
    }
    const winTitle = document.querySelector(".monaco-workbench .part.titlebar .window-title");
    if (isVisible(winTitle) && !winTitle.querySelector(".command-center") && winTitle.textContent && winTitle.textContent.trim().length > 0) {
      return winTitle;
    }
    return null;
  }

  function wrapTitleLetters(el) {
    const raw = el.textContent || "";
    if (!raw.trim()) return;
    if (el.dataset.matchaFlkText === raw && el.querySelector(".matcha-flk-ch")) return;

    titleMutating = true;
    clearTitleTimers();
    try {
      el.dataset.matchaFlkText = raw;
      clearChildren(el);
      const frag = document.createDocumentFragment();
      titleSpans = [];
      titleNonSpace = [];
      for (let i = 0; i < raw.length; i++) {
        const ch = raw[i];
        const span = document.createElement("span");
        span.className = "matcha-flk-ch";
        span.textContent = ch;
        frag.appendChild(span);
        titleSpans.push(span);
        if (ch.trim() !== "") titleNonSpace.push(span);
      }
      el.appendChild(frag);
    } finally {
      titleMutating = false;
    }
  }

  function runTitleLetterBurst(durationMs, includeWordBeats, onDone) {
    if (!titleTarget || !titleTarget.isConnected || titleNonSpace.length === 0) {
      if (onDone) onDone();
      return;
    }
    clearTitleTimers();
    resetTitleSpans();

    const cycleMs = 180;
    const sub1 = 60;
    const sub2 = 120;
    let cursor = 0;

    if (includeWordBeats) {
      const beats = [0, 380, 760];
      for (let b = 0; b < beats.length; b++) {
        const tOn = beats[b];
        const tOff = tOn + 95;
        titleTimers.push(setTimeout(function () {
          for (let i = 0; i < titleNonSpace.length; i++) {
            titleNonSpace[i].style.opacity = "0.18";
          }
        }, tOn));
        titleTimers.push(setTimeout(function () {
          for (let i = 0; i < titleNonSpace.length; i++) {
            titleNonSpace[i].style.opacity = "1";
          }
        }, tOff));
      }
    }

    while (cursor < durationMs) {
      (function (startAt) {
        const tFlicker1 = startAt;
        const tFill = startAt + sub1;
        const tFlicker2 = startAt + sub2;
        let picked = [];

        titleTimers.push(setTimeout(function () {
          if (titleNonSpace.length === 0) return;
          const count = Math.min(titleNonSpace.length, Math.floor(Math.random() * 2) + 1);
          const pool = titleNonSpace.slice();
          for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = pool[i];
            pool[i] = pool[j];
            pool[j] = tmp;
          }
          picked = pool.slice(0, count);
          for (let k = 0; k < picked.length; k++) {
            const useOutline = k === 0 && Math.random() < 0.35;
            if (useOutline) {
              picked[k].style.color = "transparent";
              picked[k].style.webkitTextStroke = "0.6px #B8F25A";
              picked[k].style.opacity = "0.85";
            } else {
              picked[k].style.opacity = TITLE_FLICKER_OPACITY;
            }
          }
        }, tFlicker1));

        if (tFill < durationMs) {
          titleTimers.push(setTimeout(function () {
            for (let k = 0; k < picked.length; k++) {
              picked[k].style.opacity = "1";
              picked[k].style.color = "";
              picked[k].style.webkitTextStroke = "";
            }
          }, tFill));
        }

        if (tFlicker2 < durationMs) {
          titleTimers.push(setTimeout(function () {
            for (let k = 0; k < picked.length; k++) {
              picked[k].style.opacity = TITLE_FLICKER_OPACITY;
            }
          }, tFlicker2));
        }
      })(cursor);
      cursor += cycleMs;
    }

    titleTimers.push(setTimeout(function () {
      resetTitleSpans();
      if (onDone) onDone();
    }, durationMs));
  }

  function scheduleTitleLoop(delayMs) {
    if (titleLoopTimer) clearTimeout(titleLoopTimer);
    titleLoopTimer = setTimeout(function () {
      const tb = document.querySelector(".monaco-workbench .part.titlebar");
      const inactive = document.hidden || (typeof document.hasFocus === "function" && !document.hasFocus()) || (tb && tb.classList.contains("inactive"));
      if (!inactive) syncTitleElement();
      if (!inactive && titleTarget && !titleHoverBusy) {
        runTitleLetterBurst(TITLE_BURST_MS, false, function () {
          scheduleTitleLoop(TITLE_REST_MS);
        });
      } else {
        scheduleTitleLoop(TITLE_REST_MS);
      }
    }, delayMs);
  }

  function onTitleMouseEnter() {
    if (titleHoverBusy || !titleTarget) return;
    titleHoverBusy = true;
    runTitleLetterBurst(1400, true, function () {
      titleHoverBusy = false;
    });
  }

  function syncTitleElement() {
    if (titleMutating) return;
    const found = findTitleTarget();
    if (!found) return;
    if (titleTarget !== found) {
      if (titleTarget) {
        titleTarget.removeEventListener("mouseenter", onTitleMouseEnter);
      }
      titleTarget = found;
      titleTarget.addEventListener("mouseenter", onTitleMouseEnter);
    }
    wrapTitleLetters(titleTarget);
  }

  /* ========================================================================
     Module B: Per-Letter Originkit Scramble Text (Opened Editor Tabs, 1x/file)
     ======================================================================== */
  const tabSeenName = new WeakMap();
  const tabRunning = new WeakMap();

  function nextGlitchChar(ch) {
    const isLower = ch === ch.toLowerCase() && ch !== ch.toUpperCase();
    const pool = isLower ? GLITCH_LOWER : GLITCH_UPPER;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function cancelTabScramble(labelEl) {
    const state = tabRunning.get(labelEl);
    if (!state) return;
    state.cancelled = true;
    for (let i = 0; i < state.timers.length; i++) clearTimeout(state.timers[i]);
    state.timers = [];
    tabRunning.delete(labelEl);
  }

  function runTabScramble(tabEl, labelEl, rawText) {
    cancelTabScramble(labelEl);
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const state = { cancelled: false, timers: [], mutating: false };
    tabRunning.set(labelEl, state);

    state.mutating = true;
    clearChildren(labelEl);
    const frag = document.createDocumentFragment();
    const charSpans = [];
    for (let i = 0; i < rawText.length; i++) {
      const sp = document.createElement("span");
      sp.className = "matcha-scr-ch";
      sp.textContent = rawText[i];
      if (rawText[i] !== " " && rawText[i] !== ".") {
        sp.style.visibility = "hidden";
      }
      frag.appendChild(sp);
      charSpans.push(sp);
    }
    labelEl.appendChild(frag);
    state.mutating = false;

    const len = rawText.length;
    const totalMs = Math.min(1300, Math.max(420, len * 52));
    const stepMs = totalMs / Math.max(1, len);
    const startAt = performance.now();
    let maxEnd = 0;

    for (let i = 0; i < len; i++) {
      (function (idx, ch, span) {
        const targetEnd = (idx + 1) * stepMs;
        const winStart = idx * stepMs;
        if (ch === " " || ch === ".") {
          state.timers.push(setTimeout(function () {
            if (state.cancelled) return;
            span.style.visibility = "visible";
            span.textContent = ch;
          }, Math.round(winStart)));
          return;
        }

        const frames = 2 + Math.floor(Math.random() * 4);
        const frameDelay = Math.max(18, Math.floor((stepMs * 1.4) / frames));

        for (let f = 0; f < frames; f++) {
          const at = Math.round(winStart + f * frameDelay);
          state.timers.push(setTimeout(function () {
            if (state.cancelled) return;
            span.style.visibility = "visible";
            span.classList.add("matcha-scr-gl");
            span.textContent = nextGlitchChar(ch);
          }, at));
        }

        const lockAt = Math.round(Math.max(targetEnd, winStart + frames * frameDelay));
        if (lockAt > maxEnd) maxEnd = lockAt;
        state.timers.push(setTimeout(function () {
          if (state.cancelled) return;
          span.style.visibility = "visible";
          span.classList.remove("matcha-scr-gl");
          span.textContent = ch;

          if (Math.random() < 0.72) {
            span.classList.add("matcha-scr-flk");
            state.timers.push(setTimeout(function () {
              if (!state.cancelled) span.classList.remove("matcha-scr-flk");
            }, 65));
          }
        }, lockAt));
      })(i, rawText[i], charSpans[i]);
    }

    const cleanupAt = Math.round(maxEnd + 140);
    state.timers.push(setTimeout(function () {
      if (state.cancelled) return;
      state.mutating = true;
      labelEl.textContent = rawText;
      state.mutating = false;
      tabRunning.delete(labelEl);
    }, cleanupAt));
  }

  function scanTabs(initialSeed) {
    const tabs = document.querySelectorAll(".monaco-workbench .part.editor .tabs-container > .tab");
    for (let i = 0; i < tabs.length; i++) {
      const tab = tabs[i];
      const labelEl = tab.querySelector(".label-name");
      if (!labelEl) continue;

      const curState = tabRunning.get(labelEl);
      if (curState && curState.mutating) continue;
      if (curState && !curState.mutating && labelEl.querySelector(".matcha-scr-ch")) {
        // Animation currently in progress on this label
        continue;
      }

      const name = (labelEl.textContent || "").trim();
      if (!name) continue;
      const prev = tabSeenName.get(tab);
      if (prev === name) continue;

      tabSeenName.set(tab, name);
      if (initialSeed && !tab.classList.contains("active")) {
        // Existing inactive tabs at startup shouldn't all scramble at once
        continue;
      }
      runTabScramble(tab, labelEl, labelEl.textContent || name);
    }
  }

  /* ========================================================================
     Scoped Observer Wiring (Titlebar + Editor Tabs ONLY — never document.body)
     ======================================================================== */
  let titleScanTimer = 0;
  function scheduleTitleScan() {
    if (titleScanTimer) return;
    titleScanTimer = setTimeout(function () {
      titleScanTimer = 0;
      syncTitleElement();
    }, 120);
  }

  let tabScanTimer = 0;
  function scheduleTabScan() {
    if (tabScanTimer) return;
    tabScanTimer = setTimeout(function () {
      tabScanTimer = 0;
      scanTabs(false);
    }, 80);
  }

  let attachedTitlebar = null;
  let attachedEditor = null;

  function attachScopedObservers() {
    const tb = document.querySelector(".monaco-workbench .part.titlebar");
    if (tb && tb !== attachedTitlebar) {
      attachedTitlebar = tb;
      syncTitleElement();
      const tbObs = new MutationObserver(function () {
        if (titleMutating) return;
        scheduleTitleScan();
      });
      tbObs.observe(tb, { subtree: true, childList: true, characterData: true });
    }

    const ed = document.querySelector(".monaco-workbench .part.editor");
    if (ed && ed !== attachedEditor) {
      attachedEditor = ed;
      scanTabs(true);
      const edObs = new MutationObserver(function (mutations) {
        for (let i = 0; i < mutations.length; i++) {
          const t = mutations[i].target;
          const el = t && t.nodeType === 1 ? t : t && t.parentElement;
          if (!el) continue;
          if (el.closest && el.closest(".tabs-container")) {
            const st = tabRunning.get(el.closest(".label-name"));
            if (st && st.mutating) continue;
            scheduleTabScan();
            return;
          }
          if (el.classList && (el.classList.contains("editor-group-container") || el.classList.contains("title"))) {
            scheduleTabScan();
            return;
          }
        }
      });
      // childList only (NO characterData) so editor typing never triggers this observer
      edObs.observe(ed, { subtree: true, childList: true });
    }

    return Boolean(attachedTitlebar && attachedEditor);
  }

  function init() {
    if (!document.body) return;
    scheduleTitleLoop(1800);
    if (!attachScopedObservers()) {
      const bootTimer = setInterval(function () {
        if (attachScopedObservers()) clearInterval(bootTimer);
      }, 600);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
