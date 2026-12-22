import test from 'node:test';
import assert from 'node:assert/strict';
import { createNavStore } from '../garden/spring/nav-store.js';
import { createNavHistory } from '../garden/spring/nav-history.js';

// A browser stand-in: capture listeners on the window run before bubble ones (as at target).
function fakeWindow(hash = '#/active-map?map=a') {
  const capture = new Set();
  const bubble = new Set();
  const entries = [{ hash, state: { cycleNavigation: { session: 'cycle-tracker-v1', depth: 0 } } }];
  let index = 0;
  const win = {
    location: { hash },
    addEventListener(type, fn, options) { if (type === 'popstate') ((options === true || options?.capture) ? capture : bubble).add(fn); },
    removeEventListener(type, fn, options) { if (type === 'popstate') ((options === true || options?.capture) ? capture : bubble).delete(fn); },
    history: {
      get state() { return entries[index].state; },
      replaceState(state, _title, h = win.location.hash) { entries[index] = { state, hash: h }; win.location.hash = h; },
      pushState(state, _title, h = win.location.hash) { entries.splice(index + 1); entries.push({ state, hash: h }); index += 1; win.location.hash = h; },
      back() { if (index > 0) move(-1); },
      forward() { if (index + 1 < entries.length) move(1); },
    },
    entries: () => entries,
    index: () => index,
    router: null,
  };
  function move(delta) {
    index += delta;
    win.location.hash = entries[index].hash;
    const event = { type: 'popstate', state: entries[index].state };
    capture.forEach(fn => fn(event));
    win.router?.(event);
    bubble.forEach(fn => fn(event));
  }
  return win;
}

const setup = (win = fakeWindow()) => {
  const nav = createNavStore({ today: () => '2026-12-22', gardenKeys: () => ['a', 'b', '+'] });
  const history = createNavHistory({ nav, window: win });
  history.start();
  return { win, nav, history };
};
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

test('going deeper in the garden adds browser history entries, focus moves do not', () => {
  const { win, nav } = setup();
  nav.enterGarden('a');
  nav.setFocusMap('b');
  nav.pluckMap('a', '2026-12');
  nav.setFocusDay('2026-12-05');
  nav.openDayPage('2026-12-05');
  assert.equal(win.entries().length, 4, 'title, garden, month, day');
  assert.deepEqual(win.entries().map(e => e.state.garden.scene), ['title', 'garden', 'month', 'day']);
  assert.equal(win.entries()[3].state.cycleNavigation.depth, 3, 'the router can still walk back through them');
});

test('the browser Back button walks the garden one scene up instead of leaving it', async () => {
  const { win, nav } = setup();
  nav.enterGarden('a');
  nav.pluckMap('a', '2026-12');
  nav.openDayPage('2026-12-05');
  win.history.back();
  await flush();
  assert.equal(nav.get().scene, 'month');
  assert.equal(nav.get().openMonth, '2026-12');
  win.history.back();
  await flush();
  assert.equal(nav.get().scene, 'garden');
  win.history.forward();
  await flush();
  assert.equal(nav.get().scene, 'month', 'Forward goes back in');
});

test('the garden Back button and Esc go through history when the scene below is in it', async () => {
  const { win, nav, history } = setup();
  nav.enterGarden('a');
  nav.pluckMap('a', '2026-12');
  assert.equal(history.back(), true);
  await flush();
  assert.equal(nav.get().scene, 'garden');
  assert.equal(win.index(), 1);
});

test('without an entry below, Back is left to the scene itself', () => {
  const { nav, history } = setup();
  assert.equal(history.back(), false);
  nav.back();
  assert.equal(nav.get().scene, 'title');
});

test('a router replace during a pop does not overwrite the entry being restored', async () => {
  const win = fakeWindow();
  const { nav } = setup(win);
  nav.enterGarden('a');
  nav.pluckMap('a', '2026-12');
  // The app re-renders on popstate; the stage may reset its scene meanwhile (another active map).
  win.router = () => nav.set({ scene: 'garden', direction: -1, openMap: null, openMonth: null });
  win.history.back();
  await flush();
  assert.equal(nav.get().scene, 'garden');
  win.history.forward();
  await flush();
  assert.equal(nav.get().scene, 'month', 'the month entry kept its own state');
});

test('leaving a day page with unsaved edits by browser Back asks first and can stay', async () => {
  const { win, nav } = setup();
  nav.enterGarden('a');
  nav.pluckMap('a', '2026-12');
  nav.openDayPage('2026-12-05');
  let asked = 0;
  nav.setDayGuard(async () => { asked += 1; return false; });
  win.history.back();
  await flush();
  assert.equal(asked, 1);
  assert.equal(nav.get().scene, 'day', 'the visitor stays on the day');
  assert.equal(win.history.state.garden.scene, 'day', 'and the history entry is the day again');
});

test('stop removes the listeners', async () => {
  const { win, nav, history } = setup();
  nav.enterGarden('a');
  history.stop();
  win.history.back();
  await flush();
  assert.equal(nav.get().scene, 'garden');
});
