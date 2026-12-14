import { isStoredProfilePhoto } from '../profile-photo.js';
import {
  FEEDBACK_PREVIEW_LENGTH, MAX_OPEN_FEEDBACK_THREADS, MAX_THREAD_IMAGES,
} from '../feedback-model.js';

const MAX_FEEDBACK_THREADS = 200;
const MAX_THREAD_MESSAGES = 100;
const MAX_AUTHOR_NAME_LENGTH = 160;

function getMessageAuthorId(thread, message) {
  return message.authorId || (message.author === 'Author' ? thread.ownerId : null);
}

function publicAuthor(profile) {
  return {
    name: typeof profile?.name === 'string' ? profile.name.trim().slice(0, MAX_AUTHOR_NAME_LENGTH) : '',
    photo: isStoredProfilePhoto(profile?.photo) ? profile.photo : '',
  };
}

// Only the newest screenshots are sent; older ones keep hasImage so the inbox can say so.
function withNewestImages(messages) {
  let remaining = MAX_THREAD_IMAGES;
  return messages.toReversed().map(message => {
    if (!message.image || remaining-- > 0) return message;
    const { image, ...rest } = message;
    void image;
    return { ...rest, hasImage: true };
  }).reverse();
}

function createMessage(userId, admin, input) {
  return {
    id: input.messageId || input.id,
    authorId: userId,
    author: admin ? 'Support' : 'Author',
    text: input.text,
    at: new Date().toISOString(),
    ...(input.image ? { image: input.image } : {}),
  };
}

export function createFeedbackRepository(sql) {
  // Returns { thread, authors }. Each participant's name and photo is sent once in
  // authors; messages refer to it by index (authorRef), never by account ID.
  async function withAuthors(row) {
    if (!row) return null;
    // Only the participants of an already authorized thread are looked up. Never return account data.
    const authorIds = [...new Set(row.messages.map(message => getMessageAuthorId(row, message)).filter(Boolean))];
    const profiles = authorIds.length ? await sql`SELECT user_id AS id,
      data->'profile'->>'name' AS name, data->'profile'->>'photo' AS photo
      FROM cycle_private.account_state WHERE user_id IN
        (SELECT jsonb_array_elements_text(${JSON.stringify(authorIds)}::jsonb))` : [];
    const profilesById = new Map(profiles.map(profile => [profile.id, profile]));
    const { ownerId, ...thread } = row;
    void ownerId;
    return {
      thread: {
        ...thread,
        messages: withNewestImages(row.messages).map(message => {
          const { authorId, ...publicMessage } = message;
          void authorId;
          const ref = authorIds.indexOf(getMessageAuthorId(row, message));
          return ref < 0 ? publicMessage : { ...publicMessage, authorRef: ref };
        }),
      },
      authors: authorIds.map(id => publicAuthor(profilesById.get(id))),
    };
  }
  async function create(userId, admin, input, message) {
    // The lock serializes concurrent creates of one owner so the count stays exact.
    // The thread being retried is excluded, so an idempotent retry is never refused.
    const [, [counted], rows] = await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`,
      sql`SELECT count(*)::int AS open FROM cycle_private.feedback
        WHERE owner_id = ${userId} AND NOT resolved AND id <> ${input.id}::uuid`,
      sql`INSERT INTO cycle_private.feedback AS current (id, owner_id, anchor, messages)
        SELECT ${input.id}::uuid, ${userId}, ${JSON.stringify(input.anchor)}::jsonb, ${JSON.stringify([message])}::jsonb
        WHERE ${admin} OR (SELECT count(*) FROM cycle_private.feedback
          WHERE owner_id = ${userId} AND NOT resolved AND id <> ${input.id}::uuid) < ${MAX_OPEN_FEEDBACK_THREADS}
        ON CONFLICT (id) DO UPDATE SET id = current.id WHERE current.owner_id = ${userId}
        RETURNING id, owner_id AS "ownerId", anchor, resolved, messages, created_at AS "createdAt"`,
    ]);
    if (!rows.length && !admin && Number(counted?.open) >= MAX_OPEN_FEEDBACK_THREADS) return { error: 'thread_limit' };
    return withAuthors(rows[0]);
  }
  return {
    // The inbox list carries only summaries (preview and message count), so its size
    // does not grow with messages, screenshots or profile photos.
    async list(userId, admin) {
      return sql`SELECT id, anchor, resolved, created_at AS "createdAt",
        left(messages->0->>'text', ${FEEDBACK_PREVIEW_LENGTH}) AS preview,
        jsonb_array_length(messages) AS "messageCount"
        FROM cycle_private.feedback WHERE owner_id = ${userId} OR ${admin}
        ORDER BY updated_at DESC LIMIT ${MAX_FEEDBACK_THREADS}`;
    },
    async get(userId, admin, id) {
      const rows = await sql`SELECT id, owner_id AS "ownerId", anchor, resolved, messages, created_at AS "createdAt"
        FROM cycle_private.feedback WHERE id = ${id}::uuid AND (owner_id = ${userId} OR ${admin})`;
      return withAuthors(rows[0]);
    },
    async write(userId, admin, input) {
      if (input.action === 'resolve' && !admin) return null;
      const message = createMessage(userId, admin, input);
      if (input.action === 'create') return create(userId, admin, input, message);
      if (input.action === 'resolve') {
        // Resolving deletes screenshots (the heavy, possibly sensitive part) and keeps
        // the text, marking each affected message. Reopening leaves messages unchanged.
        const rows = await sql`UPDATE cycle_private.feedback SET resolved = ${input.resolved}, updated_at = now(),
          messages = CASE WHEN ${input.resolved} THEN (SELECT jsonb_agg(CASE WHEN item.message ? 'image'
              THEN (item.message - 'image') || '{"imageRemoved": true}'::jsonb ELSE item.message END ORDER BY item.position)
            FROM jsonb_array_elements(messages) WITH ORDINALITY AS item(message, position)) ELSE messages END
          WHERE id = ${input.id}::uuid AND ${admin}
          RETURNING id, owner_id AS "ownerId", anchor, resolved, messages, created_at AS "createdAt"`;
        return withAuthors(rows[0]);
      }
      const rows = await sql`UPDATE cycle_private.feedback SET
        messages = CASE WHEN messages @> ${JSON.stringify([{ id: input.messageId }])}::jsonb THEN messages
          ELSE messages || ${JSON.stringify([message])}::jsonb END, updated_at = now()
        WHERE id = ${input.id}::uuid AND (owner_id = ${userId} OR ${admin})
          AND (messages @> ${JSON.stringify([{ id: input.messageId }])}::jsonb
            OR (jsonb_array_length(messages) < ${MAX_THREAD_MESSAGES}
              AND (NOT ${Boolean(input.image)} OR (SELECT count(*) FROM jsonb_array_elements(messages) AS item(message)
                WHERE item.message ? 'image') < ${MAX_THREAD_IMAGES})))
        RETURNING id, owner_id AS "ownerId", anchor, resolved, messages, created_at AS "createdAt"`;
      if (rows.length || !input.image) return withAuthors(rows[0]);
      const [full] = await sql`SELECT 1 AS full FROM cycle_private.feedback
        WHERE id = ${input.id}::uuid AND (owner_id = ${userId} OR ${admin}) AND jsonb_array_length(messages) < ${MAX_THREAD_MESSAGES}
          AND (SELECT count(*) FROM jsonb_array_elements(messages) AS item(message) WHERE item.message ? 'image') >= ${MAX_THREAD_IMAGES}`;
      return full ? { error: 'image_limit' } : null;
    },
  };
}
