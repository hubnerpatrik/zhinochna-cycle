// garden/spring/phone-sheets.js — bottom sheets that stay usable with a phone's keyboard and on short screens.
// ─────────────────────────────────────────────
// Phones open the on-screen keyboard over the page without shrinking it (Chrome's and Safari's
// default), so a sheet glued to the bottom edge would sit under the keyboard with the field being
// typed in. The visual viewport says how much the keyboard covers: that height goes to
// `--gs-kb` on the root, and touch.css lifts the sheets above it (translate, no layout per frame)
// and shortens them by it. A sheet whose content is taller than its box gets
// `.gs-sheet--scrolls`, so touch.css lets it scroll instead of taking the whole sheet for the pull.
//
//   installPhoneSheets(doc) → uninstall()
//   keyboardInset({ layoutHeight, visualHeight, visualTop }) → px covered at the bottom (0 = none)
//   sheetOverflows({ scrollHeight, clientHeight }) → boolean

/** Browser bars and zoom rounding move the visual viewport a little; a keyboard is far taller. */
const KEYBOARD_MIN = 80;

export function keyboardInset({ layoutHeight, visualHeight, visualTop = 0 }) {
  const covered = Math.round(layoutHeight - visualHeight - visualTop);
  return layoutHeight - visualHeight >= KEYBOARD_MIN && covered > 0 ? covered : 0;
}

export function sheetOverflows({ scrollHeight, clientHeight }) {
  return scrollHeight > clientHeight + 1;
}

const SHEETS = 'dialog.gs-sheet';

export function installPhoneSheets(doc = document, { narrow = () => window.innerWidth <= 640 } = {}) {
  const win = doc.defaultView;
  const root = doc.documentElement;
  const vv = win?.visualViewport;
  let inset = 0;

  function markOverflow(sheet) {
    sheet.classList.toggle('gs-sheet--scrolls', narrow() && sheet.open && sheetOverflows(sheet));
  }
  const openSheets = () => [...doc.querySelectorAll(`${SHEETS}[open]`)];

  // Content changes (a status line, a time picker, a rebuilt profile) can make a sheet scroll.
  const resizes = typeof ResizeObserver === 'function'
    ? new ResizeObserver(entries => entries.forEach(entry => markOverflow(entry.target.closest(SHEETS) ?? entry.target)))
    : null;
  function watch(sheet) {
    if (!resizes) return;
    resizes.observe(sheet);
    [...sheet.children].forEach(child => resizes.observe(child));
  }

  const opens = new MutationObserver(records => records.forEach(({ target }) => {
    if (!(target instanceof win.HTMLDialogElement) || !target.matches(SHEETS)) return;
    if (target.open) {
      // A sheet opens at its top: showModal's focus may have scrolled it to a button that sticks
      // to the bottom (touch.css) or a link near the end.
      if (narrow()) target.scrollTop = 0;
      watch(target);
      markOverflow(target);
    }
    else { resizes?.unobserve(target); target.classList.remove('gs-sheet--scrolls'); }
  }));
  opens.observe(doc.body, { attributes: true, attributeFilter: ['open'], subtree: true });

  function onViewport() {
    const next = narrow() ? keyboardInset({ layoutHeight: win.innerHeight, visualHeight: vv.height, visualTop: vv.offsetTop }) : 0;
    if (next === inset) return;
    const opening = next > inset;
    inset = next;
    if (inset) root.style.setProperty('--gs-kb', `${inset}px`);
    else root.style.removeProperty('--gs-kb');
    root.classList.toggle('gs-kb-open', inset > 0);
    // The shorter sheet may now scroll; the field being typed in stays in sight inside it.
    win.requestAnimationFrame(() => {
      openSheets().forEach(markOverflow);
      const field = doc.activeElement;
      if (opening && field?.closest?.(SHEETS)) field.scrollIntoView({ block: 'nearest' });
    });
  }
  function onResize() { openSheets().forEach(markOverflow); }

  vv?.addEventListener('resize', onViewport);
  vv?.addEventListener('scroll', onViewport);
  win.addEventListener('resize', onResize);

  return () => {
    vv?.removeEventListener('resize', onViewport);
    vv?.removeEventListener('scroll', onViewport);
    win.removeEventListener('resize', onResize);
    opens.disconnect();
    resizes?.disconnect();
    root.style.removeProperty('--gs-kb');
    root.classList.remove('gs-kb-open');
  };
}
