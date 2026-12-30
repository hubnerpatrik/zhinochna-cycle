// garden/spring/sheet-back.js — a sheet opened from another sheet's menu goes back to that menu.
// ─────────────────────────────────────────────
// Patrik (2026-12-30): a window opened from a menu (Settings → What's new, a map's menu → Rename)
// must not close everything when it is left: its button says Back and returns to the menu, with
// the focus on the row it was opened from. Esc and pulling the sheet down on a phone go back too;
// a click outside the sheets still closes them all.

/** What a sheet resolves with when the visitor went back to the menu that opened it. */
export const SHEET_BACK = 'back';

/** The label of a sheet's leaving button: Back when a menu opened it, its own word otherwise. */
export const leaveLabel = (back, ownLabel) => (back ? 'Back' : ownLabel);
