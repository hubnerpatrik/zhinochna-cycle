import { HTTP_STATUS } from '../server/http.js';
import { neon } from '@neondatabase/serverless';
import { createIdentityVerifier } from '../server/identity.js';
import { createFeedbackHandler } from '../server/feedback-handler.js';
import { createFeedbackRepository } from '../server/feedback-repository.js';
import { FEEDBACK_ENABLED } from '../feature-flags.js';
const listSetting = value => (value || '').split(',').map(item => item.trim()).filter(Boolean);
const emailSetting = value => listSetting(value).map(item => item.toLowerCase());

let configuredHandler;
export default async function handler(request, response) {
  if (!FEEDBACK_ENABLED) {
    response.setHeader('Cache-Control', 'no-store');
    return response.status(HTTP_STATUS.NOT_FOUND).json({ error: 'feedback_disabled' });
  }
  try {
    configuredHandler ||= createFeedbackHandler({
      identify: createIdentityVerifier(process.env.VITE_NEON_AUTH_URL, undefined, { includeEmail: true }),
      repository: createFeedbackRepository(neon(process.env.DATABASE_URL)),
      adminIds: listSetting(process.env.FEEDBACK_ADMIN_IDS),
      adminEmails: emailSetting(process.env.FEEDBACK_ADMIN_EMAILS),
      pinEmails: emailSetting(process.env.FEEDBACK_PIN_EMAILS),
    });
  } catch {
    response.setHeader('Cache-Control', 'no-store');
    return response.status(HTTP_STATUS.SERVICE_UNAVAILABLE).json({ error: 'storage_not_configured' });
  }
  return configuredHandler(request, response);
}
