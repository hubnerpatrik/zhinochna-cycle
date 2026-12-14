import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeedbackHandler } from '../server/feedback-handler.js';
import { createFeedbackRepository } from '../server/feedback-repository.js';
import { createFeedbackRequest } from '../feedback-transport.js';
import { MAX_OPEN_FEEDBACK_THREADS, MAX_THREAD_IMAGES, MAX_MESSAGE_LENGTH, MAX_SELECTOR_LENGTH } from '../feedback-model.js';
import { MAX_FEEDBACK_IMAGE_LENGTH } from '../feedback-image.js';
import { MAX_STORED_PHOTO_LENGTH } from '../profile-photo.js';
import { feedbackMessageHtml, resolveFeedbackAuthors } from '../ui/feedback-thread.js';
import { feedbackPanelHtml } from '../ui/feedback-view.js';
import { setLanguage } from '../i18n.js';

// Vercel rejects serverless responses above 4.5 MB.
const VERCEL_RESPONSE_LIMIT_BYTES = 4.5 * 1024 * 1024;
const jpeg = length => 'data:image/jpeg;base64,/9j/' + 'A'.repeat(length - 'data:image/jpeg;base64,/9j/'.length);
const response = () => ({ setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
const req = (method, body, query) => ({ method, body, query, headers: { authorization: 'Bearer signed', 'content-type': 'application/json' } });
const anchor = { screen: '#/active-map', selector: '#x'.repeat(MAX_SELECTOR_LENGTH / 2), label: 'Save', x: .5, y: .5, version: '0.20.1', viewport: '390x844' };

function fakeSql(respond) {
  const queries = [];
  const sql = async (strings, ...values) => {
    const query = strings.join('?'); queries.push({ query, values });
    return respond(query, values);
  };
  sql.transaction = async pending => Promise.all(pending);
  return { sql, queries };
}

function heavyThread() {
  return {
    id: crypto.randomUUID(), ownerId: 'owner', anchor, resolved: false, createdAt: '2026-12-01',
    messages: Array.from({ length: 100 }, (_, index) => ({
      id: `m${index}`, authorId: index % 2 ? 'support' : 'owner', author: index % 2 ? 'Support' : 'Author',
      text: 'ž'.repeat(MAX_MESSAGE_LENGTH), at: '2026-12-01', image: jpeg(MAX_FEEDBACK_IMAGE_LENGTH),
    })),
  };
}
const profiles = [
  { id: 'owner', name: 'Owner', photo: jpeg(MAX_STORED_PHOTO_LENGTH) },
  { id: 'support', name: 'Support person', photo: jpeg(MAX_STORED_PHOTO_LENGTH) },
];

test('a full thread with maximal screenshots, texts and photos stays below the Vercel response limit', async () => {
  const { sql } = fakeSql(query => query.includes('account_state') ? profiles : [heavyThread()]);
  const handler = createFeedbackHandler({ identify: async () => 'owner', repository: createFeedbackRepository(sql) });
  const result = response();
  await handler(req('GET', undefined, { id: crypto.randomUUID() }), result);
  assert.equal(result.code, 200);
  assert.ok(Buffer.byteLength(JSON.stringify(result.body)) < VERCEL_RESPONSE_LIMIT_BYTES);
  const { thread, authors } = result.body;
  // Photos are sent once per participant, never per message.
  assert.equal(authors.length, 2);
  assert.ok(thread.messages.every(message => !('authorPhoto' in message) && !('authorId' in message)));
  assert.equal(authors[thread.messages[0].authorRef].name, 'Owner');
  // Only the newest screenshots are included; older ones are marked as not shown.
  assert.equal(thread.messages.filter(message => message.image).length, MAX_THREAD_IMAGES);
  assert.ok(thread.messages.at(-1).image);
  assert.equal(thread.messages[0].image, undefined);
  assert.equal(thread.messages[0].hasImage, true);
});

test('the inbox list returns bounded summaries without messages, screenshots or author lookups', async () => {
  const summary = { id: crypto.randomUUID(), anchor, resolved: false, createdAt: '2026-12-01', preview: 'ž'.repeat(130), messageCount: 100 };
  const { sql, queries } = fakeSql(() => Array.from({ length: 200 }, () => summary));
  const handler = createFeedbackHandler({ identify: async () => 'owner', repository: createFeedbackRepository(sql) });
  const result = response(); await handler(req('GET'), result);
  assert.equal(queries.length, 1);
  assert.doesNotMatch(queries[0].query, /account_state/);
  assert.match(queries[0].query, /left\(messages->0->>'text', \?\)/);
  assert.match(queries[0].query, /jsonb_array_length\(messages\) AS "messageCount"/);
  assert.doesNotMatch(queries[0].query, /resolved, messages/);
  assert.ok(Buffer.byteLength(JSON.stringify(result.body)) < VERCEL_RESPONSE_LIMIT_BYTES);
});

test('marking a report resolved deletes its screenshots but keeps text; reopening keeps messages unchanged', async () => {
  const { sql, queries } = fakeSql(() => []);
  const repository = createFeedbackRepository(sql);
  await repository.write('support', true, { action: 'resolve', id: crypto.randomUUID(), resolved: true });
  assert.match(queries[0].query, /- 'image'/);
  assert.match(queries[0].query, /imageRemoved/);
  assert.match(queries[0].query, /CASE WHEN \? THEN/);
  assert.equal(queries[0].values[0], true);
  await repository.write('support', true, { action: 'resolve', id: crypto.randomUUID(), resolved: false });
  assert.equal(queries[1].values[0], false);
});

test('a reply screenshot beyond the per-thread limit is refused with a specific error, text-only replies still work', async () => {
  const id = crypto.randomUUID();
  const image = 'data:image/jpeg;base64,/9j/AAAA';
  const { sql, queries } = fakeSql(query => query.includes('SELECT 1') ? [{ full: true }] : []);
  const repository = createFeedbackRepository(sql);
  const refused = await repository.write('owner', false, { action: 'reply', id, messageId: crypto.randomUUID(), text: 'More', image });
  assert.deepEqual(refused, { error: 'image_limit' });
  assert.match(queries[0].query, /\? 'image'/);
  assert.ok(queries[0].values.includes(MAX_THREAD_IMAGES));
  assert.equal(await repository.write('owner', false, { action: 'reply', id, messageId: crypto.randomUUID(), text: 'More' }), null);
  assert.equal(queries.length, 3); // A text-only reply never needs the image check.

  const handler = createFeedbackHandler({ identify: async () => 'owner', repository: { write: async () => ({ error: 'image_limit' }) } });
  const result = response();
  await handler(req('POST', { action: 'reply', id, messageId: crypto.randomUUID(), text: 'More', image }), result);
  assert.equal(result.code, 409); assert.equal(result.body.error, 'image_limit');
});

test('creating a report is capped per owner under an advisory lock; retries and administrators are not blocked', async () => {
  const { sql, queries } = fakeSql(query => query.includes('count(*)') && query.includes('AS open') ? [{ open: MAX_OPEN_FEEDBACK_THREADS }] : []);
  const repository = createFeedbackRepository(sql);
  const input = { action: 'create', id: crypto.randomUUID(), text: 'Report', anchor };
  assert.deepEqual(await repository.write('owner', false, input), { error: 'thread_limit' });
  assert.match(queries[0].query, /pg_advisory_xact_lock\(hashtext\(\?\)\)/);
  assert.match(queries[1].query, /NOT resolved AND id <> \?::uuid/);
  assert.match(queries[2].query, /OR \?\) < \?|< \?/);
  assert.ok(queries[2].values.includes(MAX_OPEN_FEEDBACK_THREADS));

  const handler = createFeedbackHandler({ identify: async () => 'owner', repository: { write: async () => ({ error: 'thread_limit' }) } });
  const result = response(); await handler(req('POST', input), result);
  assert.equal(result.code, 429); assert.equal(result.body.error, 'thread_limit');

  const admin = fakeSql(query => query.includes('AS open') ? [{ open: 500 }] : query.includes('INSERT') ? [{ id: input.id, ownerId: 'support', anchor, resolved: false, messages: [], createdAt: '' }] : []);
  const created = await createFeedbackRepository(admin.sql).write('support', true, input);
  assert.equal(created.thread.id, input.id);
});

test('the client resolves shared author profiles and explains removed or omitted screenshots', () => {
  setLanguage('en');
  const photo = 'data:image/jpeg;base64,/9j/AAAA';
  const thread = resolveFeedbackAuthors({ id: 'x', messages: [
    { text: 'a', at: '2026-12-01', author: 'Author', authorRef: 0, imageRemoved: true },
    { text: 'b', at: '2026-12-01', author: 'Support', authorRef: 7, hasImage: true },
    { text: 'c', at: '2026-12-01', author: 'Support', authorRef: '__proto__' },
  ] }, [{ name: 'Owner', photo }]);
  assert.equal(thread.messages[0].authorName, 'Owner');
  assert.equal(thread.messages[0].authorPhoto, photo);
  assert.equal(thread.messages[1].authorName, '');
  assert.equal(thread.messages[2].authorName, '');
  assert.match(feedbackMessageHtml(thread.messages[0]), /feedback-image-note/);
  assert.match(feedbackMessageHtml(thread.messages[0]), /removed when the report was resolved/);
  assert.match(feedbackMessageHtml(thread.messages[1]), /Older screenshot not shown/);
  assert.equal(resolveFeedbackAuthors({ messages: [{ text: 'd', authorRef: 0 }] }, 'invalid').messages[0].authorName, '');
});

test('the thread view replaces the screenshot picker at the limit and warns administrators before resolving', () => {
  setLanguage('en');
  const base = {
    admin: false, busy: false, loading: false, error: '', draft: null, draftText: '', draftImage: '',
    replyText: '', replyImage: '', imageLoading: false, shown: [],
  };
  const messages = Array.from({ length: MAX_THREAD_IMAGES }, (_, index) => ({ id: `${index}`, text: 't', at: '2026-12-01', image: 'data:image/jpeg;base64,/9j/AAAA' }));
  const thread = { id: 'x', resolved: false, anchor, messages };
  const full = feedbackPanelHtml({ ...base, thread });
  assert.doesNotMatch(full, /data-image /);
  assert.match(full, /screenshot limit/);
  assert.match(feedbackPanelHtml({ ...base, thread: { ...thread, messages: messages.slice(1) } }), /data-image /);
  assert.match(feedbackPanelHtml({ ...base, admin: true, thread }), /Resolving deletes this report’s screenshots/);
  assert.doesNotMatch(feedbackPanelHtml({ ...base, admin: true, thread: { ...thread, messages: [{ text: 't', at: '2026-12-01' }] } }), /Resolving deletes/);
  const summary = { id: 's', resolved: false, anchor, preview: '<b>preview</b>', messageCount: 3 };
  const list = feedbackPanelHtml({ ...base, thread: null, shown: [summary] });
  assert.match(list, /&lt;b&gt;preview&lt;\/b&gt;/);
  assert.match(list, /Open · 3/);
});

test('feedback transport exposes the server error code so the inbox can explain limits', async context => {
  context.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'thread_limit' }, { status: 429 }));
  const request = createFeedbackRequest({ token: async () => 'token' });
  await assert.rejects(request('POST', { action: 'create', id: crypto.randomUUID(), text: 'x', anchor }), error => error.code === 'thread_limit');
});
