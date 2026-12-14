import { t } from '../i18n.js';
import { escapeHtml } from '../views/view-utils.js';
import { isStoredProfilePhoto } from '../profile-photo.js';
import { isFeedbackImage } from '../feedback-image.js';

// Responses list each participant once in authors; messages refer to it by index.
export function resolveFeedbackAuthors(thread, authors) {
  const list = Array.isArray(authors) ? authors : [];
  return {
    ...thread,
    messages: thread.messages.map(message => {
      const author = Number.isInteger(message.authorRef) ? list[message.authorRef] : undefined;
      return {
        ...message,
        authorName: typeof author?.name === 'string' ? author.name : '',
        authorPhoto: typeof author?.photo === 'string' ? author.photo : '',
      };
    }),
  };
}

function imageNoteHtml(message) {
  const note = message.imageRemoved ? 'Screenshot removed when the report was resolved.'
    : message.hasImage ? 'Older screenshot not shown.' : '';
  return note ? `<p class="feedback-image-note">${escapeHtml(t(note))}</p>` : '';
}

export function feedbackMessageHtml(message) {
  const name = message.authorName || t(message.author === 'Support' ? 'Support' : 'User');
  const photo = message.authorPhoto && isStoredProfilePhoto(message.authorPhoto)
    ? `<img class="feedback-avatar" src="${escapeHtml(message.authorPhoto)}" alt="">`
    : `<span class="feedback-avatar feedback-avatar-placeholder" aria-hidden="true">${escapeHtml(Array.from(name)[0] || '?')}</span>`;
  const attachment = isFeedbackImage(message.image) ? `<a href="${escapeHtml(message.image)}" download="feedback.jpg"><img class="feedback-attachment" src="${escapeHtml(message.image)}" alt="${escapeHtml(t('Screenshot'))}"></a>` : imageNoteHtml(message);
  return `<article><div class="feedback-message-author">${photo}<div><strong>${escapeHtml(name)}</strong> <time>${escapeHtml(new Date(message.at).toLocaleString())}</time></div></div><p>${escapeHtml(message.text)}</p>${attachment}</article>`;
}

export const countFeedbackImages = thread => (thread.messages ?? []).filter(message => message.image || message.hasImage).length;

export function feedbackResolutionHtml(thread, admin, busy) {
  if (admin !== true) return '';
  const warning = !thread.resolved && countFeedbackImages(thread)
    ? `<p class="feedback-image-note">${escapeHtml(t('Resolving deletes this report’s screenshots. The text stays.'))}</p>` : '';
  return `<button type="button" data-resolve="${thread.resolved ? 'reopen' : 'resolve'}" ${busy ? 'disabled' : ''}>${escapeHtml(t(thread.resolved ? 'Reopen report' : 'Mark resolved'))}</button>${warning}`;
}

