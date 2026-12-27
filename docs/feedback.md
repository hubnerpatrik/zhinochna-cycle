# Feedback and exports

> **Feedback is switched off.** Since December 2026 `FEEDBACK_ENABLED` in
> `feature-flags.js` is `false`: the button is hidden and `/api/feedback` answers 404.
> Stored reports stay in the database. The section below describes the feature for
> when it is switched back on.

The bug button opens a report inbox. Choose **Point to a problem**, select a control,
and send a comment. Open reports have numbered pins on the corresponding screen.
Each thread supports replies; only support administrators can resolve or reopen it. On phones the inbox is a
bottom sheet. Refresh fetches the latest replies; this is not live chat.

Reports are stored separately from cycle maps. The server authenticates each request.
Users see only their own reports; configured support administrators can see and reply
to all reports. The inbox returns the latest 200 threads as summaries (anchor, status,
a 130-character preview and the message count); opening a thread reads it in full.
Each thread accepts up to 100 messages of 4,000 characters. An ordinary account can
have at most 50 open (unresolved) reports; the 51st is refused with an explanation
until support resolves some. Retries of an already created report are never refused,
and administrators are not limited. Failed submissions retain the draft in memory until
the page is reloaded. Retry IDs prevent duplicate posts after a lost response.

Reports and replies can include one screenshot. JPG, PNG and WebP uploads up to
10 MB are resized without cropping (up to 1280 pixels on the longest side),
converted to a JPEG and limited to 140,000 data-URL characters. A preview and remove
button let the writer review it before sending. Attachments share the thread's
existing access controls and JSON message storage; no migration is required.
Only self-contained JPEG data is accepted by the API and displayed by the inbox.

A thread holds at most 10 screenshots; at the limit the picker is replaced by a note
and replies continue as text. Marking a report resolved deletes its screenshots and
keeps all text; each affected message shows "Screenshot removed when the report was
resolved." Reopening does not restore them, so the administrator sees a warning next
to **Mark resolved** whenever the thread has screenshots; anyone can attach a new one
after reopening. This keeps stored and transferred data small and removes screenshots,
which may show personal data, once they are no longer needed. Should an older thread
hold more than 10 screenshots, only the newest 10 are sent and the rest show
"Older screenshot not shown." Together these keep every response well below Vercel's
4.5 MB limit (a test checks a maximal thread).

Messages display the writer's saved profile name and photo. The server binds new
messages to the authenticated account and looks up only the name and photo of
participants in authorized threads, never their cycle records or email address.
Legacy user messages use the ticket owner's profile. Old support messages without
an account identifier retain the support label; their writer cannot be recovered
reliably. Missing names/photos use a user/support label and an initial avatar.
Thread responses list each participant's name and photo once in `authors`; messages
refer to it by index (`authorRef`), never by account ID. There is no database migration. Cached inbox data and administrator controls are
cleared when the session is concealed and while the inbox refreshes.

## Deployment

1. Run `npm run db:migrate` with the existing server-only `DATABASE_URL`. This runs
   the idempotent migrations, including `002-feedback.sql`.
2. Set server-only `FEEDBACK_ADMIN_EMAILS=support@example.com` in the deployment environment.
   Only verified email claims from signed Neon tokens count. If a provider omits
   email claims, use `FEEDBACK_ADMIN_IDS` with the verified account subject instead.
3. Deploy the frontend and `/api/feedback` together. Verify with an ordinary account
   and the administrator account. No administrator permission is derived from the client.
4. Optional: `FEEDBACK_PIN_EMAILS` lists administrator emails that also see numbered
   pins over the interface. Without it, no one sees pins.

Anchors contain the screen route, a DOM selector, a control label, relative click
coordinates, viewport dimensions and app version. They deliberately omit input
values, cycle data, screenshots and URL query parameters. Comments themselves are
shared with support. Pins identify interface elements, not a particular user's map.
Controls removed by a redesign may lose their visible pin; the report remains in
the inbox. Reports are independent of map deletion.

## Exports

The **Export** action on each map card opens an export menu. PDF download is enabled;
Excel (.xlsx) and JSON are shown as disabled options. Previously exported
Excel and JSON files remain importable. The Excel serializer preserves numeric and boolean cells and stores user text as
literal strings, never formulas. Its labels and observation values follow the
application language (English, Czech, Slovak or Ukrainian), and it includes
every recorded day's observation fields, including period intensity, custom
influence factors and nested markers as JSON values. The first worksheets contain
43-day observation cards, native temperature charts and cycle summaries; the last
sheet contains complete daily records. The CSV serializer remains available for integrations.

PDF downloads directly, with portrait A4 cards based on the supplied blank reference.
Printed labels are replaced with the application language. Cards show up to 43 calendar
days, preserve gaps, split at cycle starts and continue long cycles on subsequent cards.
Complete daily observations follow in a landscape appendix. Pages are rasterized to
preserve supported language glyphs without downloading fonts; PDF text is not selectable.
Manual annotations also appear in the observation appendix. Export never changes map data.

PDF and Excel contain the same validated single-map JSON backup as the JSON export.
Import map accepts all three original export formats and uses the existing validation,
confirmation and non-destructive shared-map import. It restores the original exported
data, including the author's profile snapshot. Edits made to worksheet cells are not
imported, and spreadsheet software may remove the embedded backup when re-saving a file.
Foreign PDF forms, scans and unrelated workbooks are rejected with an explanation;
their measurements and missing calendar dates are not guessed. JSON stays unchanged.
