import test from 'node:test';
import assert from 'node:assert/strict';

const { resolveKey, installKeymap, D_KEY_BINDINGS } = await import('../shell/keymap.js');

const element = (tagName = 'BODY', { editable = false, inside = [] } = {}) => ({
  tagName,
  isContentEditable: editable,
  closest: selector => (inside.some(name => selector.includes(name)) ? {} : null),
});

const key = (code, extra = {}) => ({
  code, key: extra.key ?? code, target: element(), defaultPrevented: false, isComposing: false,
  ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, ...extra,
});

test('1 and 2 open the garden and the chart by physical key, so Czech and Ukrainian layouts work', () => {
  assert.deepEqual(resolveKey(key('Digit1', { key: '+' })), { action: 'view', view: 'garden' });
  assert.deepEqual(resolveKey(key('Digit2', { key: 'ě' })), { action: 'view', view: 'chart' });
  assert.deepEqual(resolveKey(key('Numpad2', { key: '2' })), { action: 'view', view: 'chart' });
  assert.deepEqual(resolveKey(key('Digit1', { key: '1', shiftKey: true })), { action: 'view', view: 'garden' },
    'Shift gives the digit on Czech keyboards');
  assert.equal(resolveKey(key('Digit3', { key: 'š' })), null, 'there is no third view');
});

test('Esc and Backspace go one scene up once; a held key never climbs twice', () => {
  assert.deepEqual(resolveKey(key('Escape', { key: 'Escape' })), { action: 'up' });
  assert.deepEqual(resolveKey(key('Backspace', { key: 'Backspace' })), { action: 'up' });
  assert.equal(resolveKey(key('Escape', { key: 'Escape', repeat: true })), null);
  assert.equal(D_KEY_BINDINGS.Escape.action, 'up');
});

test('the flower keys work only in the flower and day scopes: arrows step a day, PageUp/PageDown a month', () => {
  assert.deepEqual(resolveKey(key('ArrowRight'), { scope: 'day' }), { action: 'day', delta: 1 });
  const flower = { scope: 'flower' };
  assert.deepEqual(resolveKey(key('ArrowLeft'), flower), { action: 'day', delta: -1 });
  assert.deepEqual(resolveKey(key('ArrowUp'), flower), { action: 'day', delta: -1 });
  assert.deepEqual(resolveKey(key('ArrowRight'), flower), { action: 'day', delta: 1 });
  assert.deepEqual(resolveKey(key('ArrowDown'), flower), { action: 'day', delta: 1 });
  assert.deepEqual(resolveKey(key('ArrowRight', { shiftKey: true }), flower), { action: 'day', delta: 7 });
  assert.deepEqual(resolveKey(key('PageUp'), flower), { action: 'month', delta: -1 });
  assert.deepEqual(resolveKey(key('PageDown'), flower), { action: 'month', delta: 1 });
  assert.deepEqual(resolveKey(key('Home'), flower), { action: 'day', edge: 'first' });
  assert.deepEqual(resolveKey(key('End'), flower), { action: 'day', edge: 'last' });
  assert.deepEqual(resolveKey(key('Enter'), flower), { action: 'open' });
  assert.deepEqual(resolveKey(key('NumpadEnter', { key: 'Enter' }), flower), { action: 'open' });
  assert.deepEqual(resolveKey(key('KeyE', { key: 'ě' }), flower), { action: 'edit' }, 'E by physical key');
  for (const code of ['ArrowLeft', 'PageUp', 'Home', 'Enter', 'KeyE']) {
    assert.equal(resolveKey(key(code)), null, `${code} is free outside the flower`);
  }
  for (const code of ['KeyQ', 'Digit4', 'Space']) assert.equal(resolveKey(key(code), flower), null, code);
});

test('Enter on a link or button keeps its own meaning; arrows inside lists stay native', () => {
  const flower = { scope: 'flower' };
  assert.equal(resolveKey(key('Enter', { target: element('BUTTON') }), flower), null);
  assert.equal(resolveKey(key('Enter', { target: element('A') }), flower), null);
  assert.equal(resolveKey(key('KeyE', { target: element('BUTTON') }), flower), null, 'E on a button stays the button');
  assert.deepEqual(resolveKey(key('ArrowLeft', { target: element('BUTTON') }), flower), { action: 'day', delta: -1 });
  assert.equal(resolveKey(key('ArrowLeft', { target: element('A', { inside: ['.d-switch'] }) }), flower), null, 'arrows on the switcher');
  assert.equal(resolveKey(key('Enter', { repeat: true }), flower), null, 'a held Enter opens once');
  assert.deepEqual(resolveKey(key('ArrowRight', { repeat: true }), flower), { action: 'day', delta: 1, repeat: true },
    'a held arrow is marked, so the scene can cap it at 12 steps a second');
});

test('keys typed into fields, with modifiers, during IME composition or already handled are ignored', () => {
  for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) {
    assert.equal(resolveKey(key('Digit1', { target: element(tag) })), null, tag);
  }
  assert.equal(resolveKey(key('Digit1', { target: element('DIV', { editable: true }) })), null, 'contenteditable');
  assert.equal(resolveKey(key('Digit1', { target: element('BUTTON', { inside: ['.time-picker'] }) })), null, 'time picker');
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
    assert.equal(resolveKey(key('Digit2', { [modifier]: true })), null, modifier);
  }
  assert.equal(resolveKey(key('Digit2', { isComposing: true })), null);
  assert.equal(resolveKey(key('Digit2', { keyCode: 229 })), null);
  assert.equal(resolveKey(key('Escape', { defaultPrevented: true })), null);
  assert.equal(resolveKey(null), null);
});

test('an open dialog, editor sheet or popover owns the keyboard, Esc included', () => {
  assert.equal(resolveKey(key('Escape'), { layerOpen: true }), null);
  assert.equal(resolveKey(key('Digit1'), { layerOpen: true }), null);
});

test('one listener runs actions only while D is active and finds open layers itself', () => {
  const listeners = [];
  let open = null;
  const document = {
    addEventListener: (type, handler) => listeners.push([type, handler]),
    removeEventListener: (type, handler) => listeners.splice(listeners.findIndex(entry => entry[1] === handler), 1),
    querySelector: selector => (open && selector.includes(open) ? {} : null),
  };
  let active = true;
  const actions = [];
  const uninstall = installKeymap({ document, isActive: () => active, onAction: action => actions.push(action) });
  assert.equal(listeners.length, 1);
  assert.equal(listeners[0][0], 'keydown');
  const handler = listeners[0][1];
  let prevented = 0;
  const press = (code, extra) => handler(key(code, { preventDefault: () => { prevented += 1; }, ...extra }));
  press('Digit2');
  assert.deepEqual(actions, [{ action: 'view', view: 'chart' }]);
  press('Backspace', { target: element('INPUT') });
  assert.equal(actions.length, 1, 'Backspace in a field deletes text');
  assert.equal(prevented, 1);
  open = 'dialog[open]';
  press('Escape');
  open = '.modal.show';
  press('Escape');
  open = null;
  active = false;
  press('Digit1');
  press('KeyQ');
  assert.equal(actions.length, 1, 'no action under a layer, outside D or for unbound keys');
  assert.equal(prevented, 1);
  uninstall();
  assert.equal(listeners.length, 0);
});
