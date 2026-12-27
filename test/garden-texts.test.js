import test from 'node:test';
import assert from 'node:assert/strict';
import { messages } from '../i18n/catalog.js';
import { factsOf } from '../garden/spring/month-bloom-model.js';
import { BACKDROP_NOTES } from '../garden/spring/spring-backdrop.js';

const LANGS = ['cs', 'sk', 'uk'];
// A translator that fails on any key the catalog lacks, so untranslated garden copy is caught.
const strict = (key, context) => {
  const entry = (context && messages[`${key}|${context}`]) || messages[key];
  assert.ok(entry, `missing translation: ${JSON.stringify(key)}${context ? ` (${context})` : ''}`);
  return entry[0];
};

const everything = {
  bleeding: 'menstruation', bleedingIntensity: 'heavy', temp: 36.4, measurementTime: '06:30',
  sensation: 'wet', consistency: 'stretchy', cervixFirmness: 'soft', cervixHeight: 'high', cervixOpenness: 'open',
  isFertile: true, isPeak: true, sex: true,
};

test('every row of the month record list is translated', () => {
  assert.ok(factsOf(everything, strict).length > 5);
  assert.ok(factsOf({ bleeding: 'spotting', cervixHeight: 'low', cervixOpenness: 'closed' }, strict).length > 1);
});

test('the STM jump control keeps its name in the month record list, as on the chart and in classic', () => {
  const labels = factsOf({ isPeak: true }).map(fact => fact.label);
  assert.deepEqual(labels, ['Jump control of STM']);
});

test('cervix values in the record list agree with the cervix (masculine in cs/sk)', () => {
  const text = factsOf({ cervixFirmness: 'hard', cervixHeight: 'low', cervixOpenness: 'closed' }, strict)[0].text;
  assert.equal(text, 'tuhý, nízko, uzavřený');
});

test('every backdrop note is translated (the Latin motto stays Latin in every language)', () => {
  const notes = Object.values(BACKDROP_NOTES).filter(note => note !== 'UNUM PETALUM · UNUS DIES');
  for (const note of notes) assert.ok(messages[note], `missing translation: ${note}`);
});

test('Ukrainian addresses the user formally everywhere, Czech and Slovak informally', () => {
  const informalUk = /(^|[\s«(])(ти|Ти|тебе|твій|Твій|твоя|Твоя|твої|Твої|твоє)(?=[\s.,!?»)]|$)/u;
  const formalCsSk = /(^|[\s„(])([Vv]a(š|ši|še|šeho|šemu|ším|šich|šou|ša)|Vám|vám|Vás|vás)(?=[\s.,!?“)]|$)/u;
  const offenders = Object.entries(messages).flatMap(([key, [cs, sk, uk]]) => [
    ...(informalUk.test(uk) ? [`uk ${key}: ${uk}`] : []),
    ...(formalCsSk.test(cs) ? [`cs ${key}: ${cs}`] : []),
    ...(formalCsSk.test(sk) ? [`sk ${key}: ${sk}`] : []),
  ]);
  assert.deepEqual(offenders, []);
});

test('translations write basal body temperature as BTT / БТТ, as the app and the printed chart do', () => {
  const offenders = Object.entries(messages).filter(([, values]) => values.some(text => /\bBBT\b/.test(text))).map(([key]) => key);
  assert.deepEqual(offenders, []);
});

test('the day page tip names the Previous / Next buttons with their own labels', () => {
  const tip = messages['Previous and Next move to the neighbouring days, also into the next or previous month. BBT, mucus and cervix markers are set on the chart.'];
  LANGS.forEach((lang, i) => {
    assert.ok(tip[i].includes(messages.Previous[i]), `${lang}: ${messages.Previous[i]}`);
    assert.ok(tip[i].includes(messages.Next[i]), `${lang}: ${messages.Next[i]}`);
  });
});

test('Slovak calls a petal lupienok everywhere, Ukrainian calls a fertile day плідний', () => {
  const sk = Object.entries(messages).filter(([key, [, text]]) => /petal/i.test(key) && /lístok|lístk/.test(text)).map(([key]) => key);
  assert.deepEqual(sk, []);
  const uk = Object.entries(messages).filter(([, [, , text]]) => /фертильн/i.test(text)).map(([key]) => key);
  assert.deepEqual(uk, []);
});

test('every literal the garden passes to t() has Czech, Slovak and Ukrainian copy', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const { DYNAMIC_MESSAGE_PATTERNS } = await import('../i18n/dynamic-messages.js');
  const files = ['garden', 'garden/spring', 'garden/chart'].flatMap(dir =>
    readdirSync(new URL(`../${dir}`, import.meta.url)).filter(name => name.endsWith('.js')).map(name => `${dir}/${name}`));
  const missing = [];
  for (const file of files) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    for (const [, quote, raw] of source.matchAll(/\bt\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1\s*[,)]/g)) {
      const key = raw.replace(/\\(.)/g, '$1').trim();
      if (!/[A-Za-z]{2}/.test(key) || messages[key] || DYNAMIC_MESSAGE_PATTERNS.some(([pattern]) => pattern.test(key))) continue;
      missing.push(`${file}: ${quote}${key}${quote}`);
    }
  }
  assert.deepEqual(missing, []);
});
