import test from 'node:test';
import assert from 'node:assert/strict';

const { attachDragScroll, releaseVelocity, DRAG_THRESHOLD_PX } = await import('../ui/drag-scroll.js');

/** A scrollable list stand-in: just enough of an element for pointer events and scrollTop. */
function fakeList({ scrollTop = 200, maxScroll = 2000 } = {}) {
  const list = new EventTarget();
  let top = scrollTop;
  Object.defineProperty(list, 'scrollTop', { get: () => top, set: value => { top = Math.max(0, Math.min(maxScroll, value)); } });
  list.classList = new Set();
  list.classList.toggle = (name, on) => (on ? list.classList.add(name) : list.classList.delete(name));
  list.captured = null;
  list.setPointerCapture = id => { list.captured = id; };
  list.releasePointerCapture = () => { list.captured = null; };
  list.hasPointerCapture = id => list.captured === id;
  return list;
}

function pointer(list, type, { y, pointerType = 'mouse', button = 0, timeStamp = 0 } = {}) {
  const event = new Event(type, { cancelable: true });
  Object.assign(event, { clientY: y, pointerType, button, pointerId: 1, isPrimary: true });
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  list.dispatchEvent(event);
  return event;
}

test('dragging with the mouse scrolls the list with the pointer, then reports the end', () => {
  const list = fakeList();
  const ends = [];
  attachDragScroll(list, { onEnd: () => ends.push(list.scrollTop), momentum: false });
  pointer(list, 'pointerdown', { y: 300 });
  pointer(list, 'pointermove', { y: 260, timeStamp: 16 });
  assert.equal(list.scrollTop, 240, 'pulling up by 40 px scrolls down by 40 px');
  assert.ok(list.classList.has('is-drag-scrolling'));
  pointer(list, 'pointermove', { y: 340, timeStamp: 32 });
  assert.equal(list.scrollTop, 160, 'pulling down scrolls back up past the start');
  pointer(list, 'pointerup', { y: 340, timeStamp: 48 });
  assert.deepEqual(ends, [160]);
  assert.ok(!list.classList.has('is-drag-scrolling'));
});

test('a small wobble stays a click: no scroll, no end, the click goes through', () => {
  const list = fakeList();
  let ended = false;
  attachDragScroll(list, { onEnd: () => { ended = true; }, momentum: false });
  pointer(list, 'pointerdown', { y: 300 });
  pointer(list, 'pointermove', { y: 300 - (DRAG_THRESHOLD_PX - 1) });
  pointer(list, 'pointerup', { y: 300 - (DRAG_THRESHOLD_PX - 1) });
  assert.equal(list.scrollTop, 200);
  assert.equal(ended, false);
  const click = pointer(list, 'click', { y: 300 });
  assert.equal(click.defaultPrevented, false);
});

test('the click that ends a drag does not pick the number under the pointer', () => {
  const list = fakeList();
  attachDragScroll(list, { onEnd() {}, momentum: false });
  pointer(list, 'pointerdown', { y: 300 });
  pointer(list, 'pointermove', { y: 200 });
  pointer(list, 'pointerup', { y: 200 });
  let reached = false;
  list.addEventListener('click', () => { reached = true; });
  const click = pointer(list, 'click', { y: 200 });
  assert.equal(click.defaultPrevented, true);
  assert.equal(reached, false, 'the click stops before the option handlers');
});

test('touch and pen keep the browser\'s own scrolling', () => {
  const list = fakeList();
  attachDragScroll(list, { onEnd() {}, momentum: false });
  pointer(list, 'pointerdown', { y: 300, pointerType: 'touch' });
  pointer(list, 'pointermove', { y: 200, pointerType: 'touch' });
  assert.equal(list.scrollTop, 200);
  pointer(list, 'pointerdown', { y: 300, button: 2 });
  pointer(list, 'pointermove', { y: 200 });
  assert.equal(list.scrollTop, 200, 'only the main mouse button drags');
});

test('release speed comes from the last ~100 ms of movement, in px per ms of scroll', () => {
  assert.equal(releaseVelocity([]), 0);
  assert.equal(releaseVelocity([{ t: 0, top: 0 }]), 0);
  assert.equal(releaseVelocity([{ t: 0, top: 0 }, { t: 50, top: 100 }, { t: 100, top: 200 }]), 2);
  assert.equal(releaseVelocity([{ t: 0, top: 0 }, { t: 400, top: 0 }, { t: 450, top: 100 }]), 2, 'older samples are ignored');
  assert.equal(releaseVelocity([{ t: 0, top: 0 }, { t: 100, top: 100 }, { t: 400, top: 100 }]), 0, 'a pause before release means no fling');
});
