import { useEffect } from 'react';

type FormControlElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type InteractiveElement =
  | FormControlElement
  | HTMLButtonElement
  | HTMLAnchorElement
  | HTMLElement;

type ArrowDirection = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

const NON_NAVIGABLE_INPUT_TYPES = new Set([
  'hidden',
  'file',
  'submit',
  'button',
  'reset',
  'image',
  'range',
]);

const TEXT_CARET_INPUT_TYPES = new Set([
  'text',
  'search',
  'email',
  'password',
  'tel',
  'url',
]);

function isArrowKey(key: string): key is ArrowDirection {
  return (
    key === 'ArrowUp' ||
    key === 'ArrowDown' ||
    key === 'ArrowLeft' ||
    key === 'ArrowRight'
  );
}

function isFormControl(el: Element | null): el is FormControlElement {
  if (!el) return false;
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    if (NON_NAVIGABLE_INPUT_TYPES.has(type)) return false;
    return !el.disabled;
  }
  if (el instanceof HTMLSelectElement) {
    return !el.disabled;
  }
  if (el instanceof HTMLTextAreaElement) {
    return !el.disabled;
  }
  return false;
}

function isTabElement(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.getAttribute('role') !== 'tab') return false;
  if ((el as HTMLButtonElement).disabled) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;
  return true;
}

function isInteractiveControl(el: Element | null): el is InteractiveElement {
  if (!(el instanceof HTMLElement)) return false;
  if (isFormControl(el)) return true;
  if (el instanceof HTMLButtonElement) {
    return !el.disabled;
  }
  if (el instanceof HTMLAnchorElement) {
    return el.hasAttribute('href') && el.getAttribute('aria-disabled') !== 'true';
  }
  return isTabElement(el);
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.getAttribute('tabindex') === '-1') return false;
  if (el.closest('[aria-hidden="true"], [inert], [data-disable-arrow-nav="true"]')) {
    return false;
  }
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    Number(style.opacity) === 0
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 4 && rect.height > 4;
}

function shouldJumpFromFormControl(
  el: FormControlElement,
  key: ArrowDirection,
  forceJump: boolean
): boolean {
  if (forceJump) return true;

  const isRtl = window.getComputedStyle(el).direction === 'rtl';

  if (el instanceof HTMLSelectElement) {
    return true;
  }

  if (el instanceof HTMLTextAreaElement) {
    if (el.readOnly) return true;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === null || end === null) return true;
    if (start !== end) return false;

    const val = el.value;
    if (key === 'ArrowUp') {
      return !val.slice(0, start).includes('\n');
    }
    if (key === 'ArrowDown') {
      return !val.slice(end).includes('\n');
    }
    if (key === 'ArrowLeft') {
      return isRtl ? start === val.length : start === 0;
    }
    if (key === 'ArrowRight') {
      return isRtl ? start === 0 : start === val.length;
    }
    return true;
  }

  const type = (el.type || 'text').toLowerCase();

  if (type === 'checkbox' || type === 'radio') {
    return true;
  }

  if (key === 'ArrowUp' || key === 'ArrowDown') {
    return true;
  }

  if (el.readOnly) return true;

  if (TEXT_CARET_INPUT_TYPES.has(type)) {
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === null || end === null) return true;
    if (start !== end) return false;

    const len = el.value.length;
    if (key === 'ArrowLeft') {
      return isRtl ? start === len : start === 0;
    }
    if (key === 'ArrowRight') {
      return isRtl ? start === 0 : start === len;
    }
  }

  return true;
}

interface Candidate {
  el: InteractiveElement;
  rect: DOMRect;
  cx: number;
  cy: number;
}

function getActiveModalScope(referenceEl?: Element | null): HTMLElement {
  if (referenceEl) {
    const modal = referenceEl.closest(
      '[role="dialog"], [aria-modal="true"], .fixed.inset-0'
    );
    if (modal instanceof HTMLElement) return modal;
  }
  const openModals = document.querySelectorAll<HTMLElement>(
    '[role="dialog"], [aria-modal="true"], .fixed.inset-0.z-50'
  );
  for (let i = openModals.length - 1; i >= 0; i--) {
    if (isElementVisible(openModals[i])) {
      return openModals[i];
    }
  }
  return document.body;
}

function collectCandidates(
  scope: HTMLElement,
  selector: string
): Candidate[] {
  const nodes = scope.querySelectorAll<HTMLElement>(selector);
  const candidates: Candidate[] = [];

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!isInteractiveControl(node)) continue;
    if (!isElementVisible(node)) continue;
    const rect = node.getBoundingClientRect();
    candidates.push({
      el: node,
      rect,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
    });
  }

  candidates.sort((a, b) => {
    const rowDiff = a.cy - b.cy;
    if (Math.abs(rowDiff) > 18) return rowDiff;
    return a.cx - b.cx;
  });

  return candidates;
}

function findSpatialTarget(
  candidates: Candidate[],
  current: Candidate,
  key: ArrowDirection
): InteractiveElement | null {
  const others = candidates.filter((c) => c.el !== current.el);
  if (others.length === 0) return null;

  const verticalThreshold = Math.max(6, current.rect.height * 0.35);

  if (key === 'ArrowDown') {
    const below = others.filter((c) => c.cy > current.cy + verticalThreshold);
    if (below.length === 0) return null;

    let minDy = Infinity;
    for (const c of below) {
      const dy = c.cy - current.cy;
      if (dy < minDy) minDy = dy;
    }

    const nextRow = below.filter((c) => c.cy - current.cy <= minDy + 26);
    nextRow.sort((a, b) => {
      const dxDiff = Math.abs(a.cx - current.cx) - Math.abs(b.cx - current.cx);
      if (Math.abs(dxDiff) > 4) return dxDiff;
      return a.cy - b.cy;
    });
    return nextRow[0]?.el ?? null;
  }

  if (key === 'ArrowUp') {
    const above = others.filter((c) => current.cy - c.cy > verticalThreshold);
    if (above.length === 0) return null;

    let minDy = Infinity;
    for (const c of above) {
      const dy = current.cy - c.cy;
      if (dy < minDy) minDy = dy;
    }

    const prevRow = above.filter((c) => current.cy - c.cy <= minDy + 26);
    prevRow.sort((a, b) => {
      const dxDiff = Math.abs(a.cx - current.cx) - Math.abs(b.cx - current.cx);
      if (Math.abs(dxDiff) > 4) return dxDiff;
      return b.cy - a.cy;
    });
    return prevRow[0]?.el ?? null;
  }

  const currentIdx = candidates.findIndex((c) => c.el === current.el);

  if (key === 'ArrowRight') {
    const sameRowRight = others.filter((c) => {
      const rowTol = Math.max(
        18,
        Math.min(current.rect.height, c.rect.height) * 0.85
      );
      return Math.abs(c.cy - current.cy) <= rowTol && c.cx > current.cx + 4;
    });

    if (sameRowRight.length > 0) {
      sameRowRight.sort((a, b) => {
        const dxDiff = a.cx - current.cx - (b.cx - current.cx);
        if (Math.abs(dxDiff) > 4) return dxDiff;
        return Math.abs(a.cy - current.cy) - Math.abs(b.cy - current.cy);
      });
      return sameRowRight[0].el;
    }

    if (currentIdx !== -1 && currentIdx + 1 < candidates.length) {
      return candidates[currentIdx + 1].el;
    }
    return null;
  }

  if (key === 'ArrowLeft') {
    const sameRowLeft = others.filter((c) => {
      const rowTol = Math.max(
        18,
        Math.min(current.rect.height, c.rect.height) * 0.85
      );
      return Math.abs(c.cy - current.cy) <= rowTol && c.cx < current.cx - 4;
    });

    if (sameRowLeft.length > 0) {
      sameRowLeft.sort((a, b) => {
        const dxDiff = current.cx - a.cx - (current.cx - b.cx);
        if (Math.abs(dxDiff) > 4) return dxDiff;
        return Math.abs(a.cy - current.cy) - Math.abs(b.cy - current.cy);
      });
      return sameRowLeft[0].el;
    }

    if (currentIdx > 0) {
      return candidates[currentIdx - 1].el;
    }
    return null;
  }

  return null;
}

function focusTarget(
  target: InteractiveElement,
  key?: ArrowDirection | 'Home' | 'End'
): void {
  target.focus({ preventScroll: true });
  target.scrollIntoView({
    block: 'nearest',
    inline: 'nearest',
    behavior: 'smooth',
  });

  if (
    (key === 'ArrowLeft' || key === 'ArrowRight') &&
    (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
  ) {
    const type =
      target instanceof HTMLInputElement
        ? (target.type || 'text').toLowerCase()
        : 'textarea';

    if (type === 'textarea' || TEXT_CARET_INPUT_TYPES.has(type)) {
      const isRtl = window.getComputedStyle(target).direction === 'rtl';
      const caretPos =
        key === 'ArrowRight'
          ? isRtl
            ? target.value.length
            : 0
          : isRtl
          ? 0
          : target.value.length;
      try {
        target.setSelectionRange(caretPos, caretPos);
      } catch {
        // Ignore inputs that disallow setSelectionRange
      }
    }
  }
}

function getTabsInTablist(tablist: HTMLElement): HTMLElement[] {
  const nodes = tablist.querySelectorAll<HTMLElement>('[role="tab"]');
  const tabs: HTMLElement[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const tab = nodes[i];
    if (tab.closest('[role="tablist"]') !== tablist) continue;
    if (!isTabElement(tab)) continue;
    if (!isElementVisible(tab)) continue;
    tabs.push(tab);
  }
  return tabs;
}

function activateTab(tab: HTMLElement, key: ArrowDirection | 'Home' | 'End'): void {
  tab.click();
  focusTarget(tab, key);
  // Keep focus anchored on the tab if clicking triggered an async/batch re-render
  window.requestAnimationFrame(() => {
    if (document.body.contains(tab) && document.activeElement !== tab) {
      tab.focus({ preventScroll: true });
    }
  });
}

function findPrimaryTablist(scope: HTMLElement): HTMLElement | null {
  const tablists = Array.from(scope.querySelectorAll<HTMLElement>('[role="tablist"]')).filter(
    (tl) => isElementVisible(tl) && getTabsInTablist(tl).length > 1
  );
  if (tablists.length === 0) return null;

  // Prefer horizontal main workspace tablist over vertical sidebar when both exist
  const horizontal = tablists.find(
    (tl) => tl.getAttribute('aria-orientation') !== 'vertical'
  );
  return horizontal || tablists[0];
}

function stepTablist(
  tablist: HTMLElement,
  direction: 'next' | 'prev' | 'first' | 'last',
  currentTab?: HTMLElement | null
): boolean {
  const tabs = getTabsInTablist(tablist);
  if (tabs.length === 0) return false;

  const activeIdx = currentTab
    ? tabs.indexOf(currentTab)
    : tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
  const baseIdx = activeIdx >= 0 ? activeIdx : 0;

  let nextIdx = baseIdx;
  if (direction === 'next') {
    nextIdx = (baseIdx + 1) % tabs.length;
  } else if (direction === 'prev') {
    nextIdx = (baseIdx - 1 + tabs.length) % tabs.length;
  } else if (direction === 'first') {
    nextIdx = 0;
  } else if (direction === 'last') {
    nextIdx = tabs.length - 1;
  }

  const nextTab = tabs[nextIdx];
  if (!nextTab) return false;

  const keyHint: ArrowDirection | 'Home' | 'End' =
    direction === 'first'
      ? 'Home'
      : direction === 'last'
      ? 'End'
      : direction === 'next'
      ? 'ArrowRight'
      : 'ArrowLeft';
  activateTab(nextTab, keyHint);
  return true;
}

export function useGlobalKeyboardNavigation(): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey) {
        return;
      }

      // Global Tablist Shortcuts (works anywhere, even while typing in a deep form)
      if (
        e.altKey &&
        !e.ctrlKey &&
        (e.key === 't' ||
          e.key === 'T' ||
          e.key === 'PageDown' ||
          e.key === 'PageUp' ||
          e.key === '[' ||
          e.key === ']')
      ) {
        const activeEl = document.activeElement;
        const scope = getActiveModalScope(activeEl);
        const currentTablist =
          activeEl instanceof HTMLElement
            ? (activeEl.closest('[role="tablist"]') as HTMLElement | null)
            : null;
        const targetTablist = currentTablist || findPrimaryTablist(scope);
        if (!targetTablist) return;

        if (e.key === 't' || e.key === 'T') {
          const tabs = getTabsInTablist(targetTablist);
          const selected =
            tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];
          if (selected) {
            e.preventDefault();
            focusTarget(selected);
          }
          return;
        }

        const dir = e.key === 'PageDown' || e.key === ']' ? 'next' : 'prev';
        const activeTab = isTabElement(activeEl) ? activeEl : null;
        if (stepTablist(targetTablist, dir, activeTab)) {
          e.preventDefault();
        }
        return;
      }

      if (e.shiftKey) return;

      const activeEl = document.activeElement;

      // 1. Focused on a [role="tab"] inside a [role="tablist"]
      if (isTabElement(activeEl)) {
        const tablist = activeEl.closest('[role="tablist"]');
        if (tablist instanceof HTMLElement) {
          const isVertical = tablist.getAttribute('aria-orientation') === 'vertical';
          const isRtl = window.getComputedStyle(tablist).direction === 'rtl';

          if (e.key === 'Home') {
            e.preventDefault();
            stepTablist(tablist, 'first', activeEl);
            return;
          }
          if (e.key === 'End') {
            e.preventDefault();
            stepTablist(tablist, 'last', activeEl);
            return;
          }

          if (!isVertical && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
            e.preventDefault();
            const dir =
              e.key === 'ArrowRight'
                ? isRtl
                  ? 'prev'
                  : 'next'
                : isRtl
                ? 'next'
                : 'prev';
            stepTablist(tablist, dir, activeEl);
            return;
          }

          if (isVertical && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            stepTablist(tablist, e.key === 'ArrowDown' ? 'next' : 'prev', activeEl);
            return;
          }
        }
      }

      if (!isArrowKey(e.key)) return;

      // 2. No element focused yet (document.body / documentElement):
      // Allow ArrowLeft/ArrowRight to immediately enter/switch the active tab bar
      // as long as the viewport itself is not horizontally scrolled.
      if (
        !activeEl ||
        activeEl === document.body ||
        activeEl === document.documentElement
      ) {
        if (
          (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
          document.documentElement.scrollWidth <= window.innerWidth + 2
        ) {
          const scope = getActiveModalScope();
          const tablist = findPrimaryTablist(scope);
          if (tablist) {
            e.preventDefault();
            const isVertical = tablist.getAttribute('aria-orientation') === 'vertical';
            if (isVertical) {
              const tabs = getTabsInTablist(tablist);
              const selected =
                tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];
              if (selected) focusTarget(selected);
            } else {
              const isRtl = window.getComputedStyle(tablist).direction === 'rtl';
              const dir =
                e.key === 'ArrowRight'
                  ? isRtl
                    ? 'prev'
                    : 'next'
                  : isRtl
                  ? 'next'
                  : 'prev';
              stepTablist(tablist, dir);
            }
          }
        }
        return;
      }

      if (!isInteractiveControl(activeEl)) return;
      if (activeEl.closest('[data-disable-arrow-nav="true"]')) return;

      const scope = getActiveModalScope(activeEl);

      // 3. Focused on a form control (input, select, textarea)
      if (isFormControl(activeEl)) {
        const forceJump = e.ctrlKey || e.altKey;
        if (!shouldJumpFromFormControl(activeEl, e.key, forceJump)) {
          return;
        }

        const formCandidates = collectCandidates(scope, 'input, select, textarea');
        const currentForm = formCandidates.find((c) => c.el === activeEl);
        if (currentForm) {
          const formTarget = findSpatialTarget(formCandidates, currentForm, e.key);
          if (formTarget) {
            e.preventDefault();
            focusTarget(formTarget, e.key);
            return;
          }
        }

        // Smart edge climb: from topmost/bottommost input, ArrowUp/ArrowDown reaches tabs or action buttons
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          const allCandidates = collectCandidates(
            scope,
            'input, select, textarea, [role="tab"], button, a[href]'
          );
          const currentAll = allCandidates.find((c) => c.el === activeEl);
          if (currentAll) {
            const target = findSpatialTarget(allCandidates, currentAll, e.key);
            if (target) {
              e.preventDefault();
              focusTarget(target, e.key);
            }
          }
        }
        return;
      }

      // 4. Focused on a [role="tab"] (exit directions) or any <button> / <a href>
      const allCandidates = collectCandidates(
        scope,
        'input, select, textarea, [role="tab"], button, a[href]'
      );
      const current = allCandidates.find((c) => c.el === activeEl);
      if (!current) return;

      // When stepping down from a horizontal tablist, prefer landing in the content below
      // (skip sibling tabs in the same tablist so ArrowDown cleanly enters the tab's content)
      const activeTablist = activeEl.closest('[role="tablist"]');
      const filteredCandidates =
        isTabElement(activeEl) && activeTablist
          ? allCandidates.filter(
              (c) => c.el === activeEl || c.el.closest('[role="tablist"]') !== activeTablist
            )
          : allCandidates;

      const target = findSpatialTarget(filteredCandidates, current, e.key);
      if (!target) return;

      e.preventDefault();
      focusTarget(target, e.key);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
