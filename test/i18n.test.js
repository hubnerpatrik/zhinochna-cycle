import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { messages } from '../i18n/catalog.js';
import { getLanguage, getLocale, LANGUAGE_KEY, setLanguage, setText, t, translateDOM } from '../i18n.js';
import { MemoryStorage } from './setup.js';

test('English is the default; supported languages persist with standard locale codes', () => {
  assert.equal(getLanguage(), 'en');
  const storage = new MemoryStorage();
  for (const [language, locale, label] of [['uk', 'uk-UA', 'Зберегти'], ['cs', 'cs-CZ', 'Uložit'], ['sk', 'sk-SK', 'Uložiť'], ['en', 'en-GB', 'Save']]) {
    setLanguage(language, storage);
    assert.equal(storage.getItem(LANGUAGE_KEY), language);
    assert.equal(getLocale(), locale);
    assert.equal(t('Save'), label);
  }
  setLanguage('invalid', storage);
  assert.equal(getLanguage(), 'en');
  setLanguage('cs', { setItem() { throw Error('blocked storage'); } });
  assert.equal(t('Cycle day 12'), 'Den cyklu 12');
  setLanguage('en', storage);
});

test('dynamic translations preserve user text, including strings that resemble labels', () => {
  setLanguage('cs');
  assert.equal(t('Notes: Save'), 'Poznámky: Save');
  assert.equal(t('Color: Other (White)'), 'Barva: Jiné (White)');
  assert.equal(t('“Save” imported ✓'), '„Save“ importována ✓');
  assert.equal(t('From 2026-09-01 · history 3/6 · incomplete records'), 'Od 2026-09-01 · historie 3/6 · neúplné záznamy');
  assert.equal(t('History: 3/6 completed cycles · missing or conflicting records.'), 'Historie: 3/6 dokončených cyklů · chybějící nebo rozporné záznamy.');
  setLanguage('en');
});

test('marked labels switch repeatedly and clear without touching unmarked user data', () => {
  const element = () => ({
    attributes: {}, textContent: '',
    setAttribute(key, value) { this.attributes[key] = value; },
    getAttribute(key) { return this.attributes[key] ?? null; },
    hasAttribute(key) { return Object.hasOwn(this.attributes, key); },
    matches() { return this.hasAttribute('data-i18n'); }, querySelectorAll() { return []; },
  });
  const label = element();
  const userName = element();
  userName.textContent = 'Save';
  setText(label, 'Save');
  for (const language of ['cs', 'uk', 'en', 'sk']) {
    setLanguage(language);
    translateDOM(label); translateDOM(userName);
    assert.equal(label.textContent, t('Save'));
    assert.equal(userName.textContent, 'Save');
  }
  setText(label, ''); translateDOM(label);
  assert.equal(label.textContent, '');
  setLanguage('en');
});

test('every marked static label has translations in all three additional languages', () => {
  const paths = ['index.html', ...['ui', 'views'].flatMap(dir => readdirSync(dir).filter(name => name.endsWith('.js')).map(name => `${dir}/${name}`))];
  const missing = new Set();
  for (const path of paths) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    const labels = [...source.matchAll(/data-i18n>([^<>]+)</g), ...source.matchAll(/data-i18n-(?:aria-label|title|placeholder)="([^"$]+)"/g)];
    for (const [, value] of labels) {
      const key = value.trim();
      if (/[${}]/.test(key) || ['P', 'DEV RESET'].includes(key) || !/[A-Za-z]/.test(key)) continue;
      if (!messages[key]?.every(Boolean) || messages[key].length !== 3) missing.add(key);
    }
  }
  assert.deepEqual([...missing], []);
});

test('the undo texts are translated into every supported language', () => {
  for (const text of ['Undo', 'Map restored ✓']) {
    assert.ok(messages[text], `${text} has a translation entry`);
    assert.equal(messages[text].length, 3);
    assert.ok(messages[text].every(translation => translation && translation !== text));
  }
});

test('cervix openness uses its own grammatical form, separate from map status', async () => {
  const { observationText } = await import('../export-data.js');
  const expected = { cs: ['Otevřený', 'Uzavřený', 'Otevřená'], sk: ['Otvorený', 'Zatvorený', 'Otvorená'], uk: ['Відкрита', 'Закрита', 'Відкрита'] };
  for (const [language, [open, closed, mapOpen]] of Object.entries(expected)) {
    setLanguage(language);
    assert.equal(t('Open', 'cervix'), open);
    assert.equal(t('Closed', 'cervix'), closed);
    assert.equal(t('Open'), mapOpen);
    assert.equal(observationText('cervixOpenness', 'open'), open);
    assert.equal(t('Openness: Closed'), `${t('Openness')}: ${closed}`);
    assert.equal(t('Height: High · Openness: Open'), `${t('Height')}: ${t('High')} · ${t('Openness')}: ${open}`);
  }
  setLanguage('en');
  assert.equal(t('Open', 'cervix'), 'Open');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /data-value="open" data-i18n-context="cervix" data-i18n>Open</);
  assert.match(html, /data-value="closed" data-i18n-context="cervix" data-i18n>Closed</);
});

test('error messages raised outside the UI layer are translated', () => {
  for (const text of ['Application data could not be saved.', 'Browser storage is unavailable.',
    'Maps changed in another tab. Reload before editing.', 'Reload cloud data before editing.', 'Map is too long to export.', 'BBT']) {
    assert.equal(messages[text]?.length, 3, text);
    assert.ok(messages[text].every(Boolean), text);
  }
});

test('Slovak copy uses ťuknutie for taps and cs/sk copy addresses the user informally', () => {
  const all = Object.values(messages);
  assert.deepEqual(all.map(([, sk]) => sk).filter(text => /klepn/i.test(text)), []);
  const formal = /\b(Vyberte|Uložte|Přidejte|Pridajte|Potvrďte|Přetáhněte|Potiahnite)\b/;
  assert.deepEqual(all.flatMap(([cs, sk]) => [cs, sk]).filter(text => formal.test(text)), []);
});

test('recorded day counts use the plural forms of each language', () => {
  const previous = getLanguage();
  const expected = {
    en: ['1 recorded day', '3 recorded days', '5 recorded days'],
    cs: ['1 zaznamenaný den', '3 zaznamenané dny', '5 zaznamenaných dní'],
    sk: ['1 zaznamenaný deň', '3 zaznamenané dni', '5 zaznamenaných dní'],
    uk: ['1 записаний день', '3 записані дні', '5 записаних днів'],
  };
  for (const [language, labels] of Object.entries(expected)) {
    setLanguage(language);
    assert.deepEqual([t('1 recorded day'), t('3 recorded days'), t('5 recorded days')], labels, language);
  }
  setLanguage(previous);
});
