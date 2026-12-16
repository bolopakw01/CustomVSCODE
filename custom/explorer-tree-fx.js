/*
 * Explorer Super Awesome File Structure — Smooth Unfold & Last-Sibling Tree Connectors
 * From Uiverse.io by ashif_6672 - https://uiverse.io/ashif_6672/nice-warthog-84
 * MIT License, Copyright (c) ashif_6672 (Ashif)
 *
 * Adapted for VS Code Explorer's virtualized monaco-list DOM:
 * - Marks last sibling rows (`aria-posinset === aria-setsize`) so CSS draws crisp L-connectors.
 * - Plays a smooth staggered unfold transition on child rows ONLY when a folder expands
 *   (never during normal scrolling), replicating the CSS grid-template-rows reveal.
 */
(function () {
  "use strict";

  const STYLE_ID = "matcha-explorer-tree-fx-style";
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      @keyframes matcha-tree-unfold {
        0% {
          opacity: 0;
          transform: translateY(-6px);
        }
        100% {
          opacity: 1;
          transform: translateY(0);
        }
      }
      .explorer-folders-view .monaco-list-row > .monaco-tl-row.matcha-tree-entering {
        animation: matcha-tree-unfold 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
        animation-delay: var(--matcha-tree-delay, 0ms);
      }
    `;
    document.head.appendChild(style);
  }

  let observedRowsEl = null;
  let rowsObserver = null;
  let syncScheduled = false;

  function updateRowLastFlag(row) {
    if (!row || !row.classList || !row.classList.contains("monaco-list-row")) {
      return;
    }
    const pos = row.getAttribute("aria-posinset");
    const size = row.getAttribute("aria-setsize");
    const isLast = Boolean(pos && size && pos === size);
    const hasFlag = row.getAttribute("data-matcha-last") === "1";
    if (isLast && !hasFlag) {
      row.setAttribute("data-matcha-last", "1");
    } else if (!isLast && hasFlag) {
      row.removeAttribute("data-matcha-last");
    }
  }

  function syncAllRows() {
    syncScheduled = false;
    if (!observedRowsEl || !observedRowsEl.isConnected) return;
    const rows = observedRowsEl.children;
    for (let i = 0; i < rows.length; i++) {
      updateRowLastFlag(rows[i]);
    }
  }

  function scheduleSync() {
    if (syncScheduled) return;
    syncScheduled = true;
    requestAnimationFrame(syncAllRows);
  }

  function animateExpandedFolder(folderRow) {
    if (!observedRowsEl || !folderRow || !folderRow.isConnected) return;
    const folderTop = parseFloat(folderRow.style.top);
    const folderLevel = parseInt(folderRow.getAttribute("aria-level") || "0", 10);
    if (!Number.isFinite(folderTop) || !folderLevel) return;

    requestAnimationFrame(() => {
      if (!observedRowsEl || !observedRowsEl.isConnected) return;
      const rows = Array.from(observedRowsEl.children)
        .filter((el) => el.classList && el.classList.contains("monaco-list-row"))
        .map((el) => ({
          el,
          top: parseFloat(el.style.top),
          level: parseInt(el.getAttribute("aria-level") || "0", 10),
        }))
        .filter((item) => Number.isFinite(item.top) && item.top > folderTop)
        .sort((a, b) => a.top - b.top);

      let animated = 0;
      for (let i = 0; i < rows.length && animated < 12; i++) {
        if (rows[i].level <= folderLevel) break;
        const inner = rows[i].el.querySelector(":scope > .monaco-tl-row");
        if (!inner) continue;
        const delay = animated * 16;
        inner.classList.remove("matcha-tree-entering");
        inner.style.setProperty("--matcha-tree-delay", `${delay}ms`);
        void inner.offsetWidth;
        inner.classList.add("matcha-tree-entering");
        setTimeout(() => {
          inner.classList.remove("matcha-tree-entering");
          inner.style.removeProperty("--matcha-tree-delay");
        }, 320 + delay);
        animated++;
      }
    });
  }

  function attachToExplorer() {
    const rowsEl = document.querySelector(
      ".monaco-workbench .part.sidebar .explorer-folders-view .monaco-list-rows"
    );
    if (rowsEl === observedRowsEl && rowsEl && rowsEl.isConnected) {
      return;
    }

    if (rowsObserver) {
      rowsObserver.disconnect();
      rowsObserver = null;
    }
    observedRowsEl = rowsEl || null;
    if (!observedRowsEl) return;

    syncAllRows();

    rowsObserver = new MutationObserver((mutations) => {
      let needsSync = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === "childList") {
          needsSync = true;
        } else if (m.type === "attributes" && m.target instanceof HTMLElement) {
          if (m.attributeName === "aria-posinset" || m.attributeName === "aria-setsize") {
            updateRowLastFlag(m.target);
          } else if (
            m.attributeName === "aria-expanded" &&
            m.oldValue === "false" &&
            m.target.getAttribute("aria-expanded") === "true"
          ) {
            animateExpandedFolder(m.target);
            needsSync = true;
          }
        }
      }
      if (needsSync) scheduleSync();
    });

    rowsObserver.observe(observedRowsEl, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ["aria-posinset", "aria-setsize", "aria-expanded"],
    });
  }

  function init() {
    attachToExplorer();
    const rootObserver = new MutationObserver(() => {
      if (!observedRowsEl || !observedRowsEl.isConnected) {
        attachToExplorer();
      }
    });
    rootObserver.observe(document.body, { childList: true, subtree: true });
    setInterval(() => {
      if (!observedRowsEl || !observedRowsEl.isConnected) {
        attachToExplorer();
      }
    }, 2000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
