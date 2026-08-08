# Resend — concepts and how this project uses them

[Resend](https://resend.com) is the transactional/marketing email API this project uses for
outbound email (contact form notifications today; see "Not yet wired up" below for what else it
can power). This doc summarizes the parts of the Resend docs that matter here and maps each one to
a file in this repo.

## Core concepts

### 1. API key + verified domain
Every send requires a `RESEND_API_KEY` and a **verified sending domain** (DNS: DKIM/SPF/MX records
added at your DNS host, verified from the Resend dashboard). Until a domain is verified, Resend's
shared `onboarding@resend.dev` sender works but **only delivers to the account owner's own inbox**
— fine for testing, not for real contact-form traffic reaching a stranger's confirmation email.

Best practice: send from a subdomain (e.g. `notifications@yourdomain.com`), not the root domain.

### 2. Sending an email (Node.js SDK)
```ts
import { Resend } from 'resend';
const resend = new Resend(process.env.RESEND_API_KEY);

const { data, error } = await resend.emails.send({
  from: 'Portfolio <onboarding@resend.dev>',
  to: ['someone@example.com'],
  subject: 'Hello',
  html: '<p>...</p>',
  replyTo: 'sender@example.com', // optional
  tags: [{ name: 'category', value: 'contact-form' }], // optional, for filtering in the dashboard
});

if (error) { /* handle — Resend returns errors in the response, doesn't throw */ }
```
Key gotchas:
- The SDK returns `{ data, error }` — it does **not** throw on API errors. Always check `error`.
- Params are camelCase (`replyTo`, `scheduledAt`), not snake_case.
- Server-side only (API routes / server actions) — never call it from client components.
- `react` param accepts a React Email component instead of `html`, if templates grow complex
  enough to warrant that dependency.

**This repo:** `src/lib/resend.ts` wraps this in a `sendEmail()` helper that lazily constructs the
client (so a missing API key only breaks the call site that tries to send, not every import) and
throws a plain `Error` on failure so callers use normal try/catch instead of manually checking
`{data, error}` everywhere.

### 3. Templates
`src/lib/email-templates.ts` has small HTML-string builders (`contactNotificationHtml`,
`contactConfirmationHtml`) rather than React Email components — not worth the extra dependency for
two short emails. All user-supplied fields are HTML-escaped before interpolation (the contact form
message body is untrusted input).

### 4. Idempotency keys
For anything that might be retried (e.g. a webhook handler that could receive the same event
twice), pass `idempotencyKey: '<event-type>/<entity-id>'` in the send call. Resend dedupes on that
key for 24h and returns the original response instead of sending twice. **Not currently used
anywhere in this repo** — the contact form is a direct user submission, not a retried job — but add
it if webhook-triggered sends are introduced later.

### 5. Batch sending
`resend.batch.send([...])` sends up to 100 distinct emails in one call (no attachments, no
scheduling, all-or-nothing validation). Relevant if the weekly-summary / manager-dashboard emails
described in `.claude/CLAUDE.md` get built — that's a natural fit for batch instead of N
sequential single sends.

### 6. Webhooks (inbound events)
Resend can POST delivery/bounce/complaint events (and inbound email) to a webhook URL, signed with
Svix:
```ts
const event = resend.webhooks.verify({
  payload,
  headers: {
    id: req.headers.get('svix-id'),
    timestamp: req.headers.get('svix-timestamp'),
    signature: req.headers.get('svix-signature'),
  },
  secret: process.env.RESEND_WEBHOOK_SECRET,
});
```
**Not set up in this repo.** Would matter for: tracking bounces/complaints on the confirmation
email sent to contact-form submitters, or building the "notify me + sync to calendar" flow
discussed separately.

### 7. Audiences / contacts / broadcasts
Resend also has a mailing-list product (`resend.contacts.create`, `resend.broadcasts.create`) —
essentially a Mailchimp alternative. **Not used here**: the newsletter signup on this site
(`src/components/Mailchimp.tsx`) still posts directly to Mailchimp's own embedded-form endpoint, so
Resend has no role in newsletter signups today.

### 8. Rate limits & retries
Default 10 req/s. Retry only on `429`/`500` with exponential backoff; everything else (`400`,
`401`, `403`, `422`) means fix the request, not retry it. Not implemented here since the contact
form is a single low-volume send, not a bulk job — revisit if batch/broadcast sending is added.

## Applied in this repo

| Concept | File | Status |
|---|---|---|
| Client wrapper | `src/lib/resend.ts` | ✅ implemented |
| HTML templates | `src/lib/email-templates.ts` | ✅ implemented |
| Contact form → owner notification + sender confirmation | `src/app/utils/actions.ts` (`sendContactForm`) | ✅ implemented — was previously a stub that only `console.log`ged |
| Contact page error/success handling | `src/app/contact/page.tsx` | ✅ updated to surface the action's real success/error instead of assuming success |
| Idempotency keys | — | not needed yet (no retried sends) |
| Batch sending | — | not needed yet (no bulk sends) |
| Webhooks | — | not set up |
| Audiences/broadcasts | — | not used; newsletter stays on Mailchimp |

## Required environment variables

Add these to `.env.local` (and to Vercel → Project Settings → Environment Variables for
production):

```env
RESEND_API_KEY=re_...                          # from https://resend.com/api-keys
RESEND_FROM_EMAIL="Portfolio <notifications@yourdomain.com>"   # must be on a verified domain
CONTACT_NOTIFICATION_EMAIL=you@example.com     # where contact-form submissions land; falls back to MANAGER_EMAIL if unset
```

Until `RESEND_API_KEY` is set, `sendEmail()` throws immediately with a message pointing here.
Until `CONTACT_NOTIFICATION_EMAIL` (or `MANAGER_EMAIL`) is set, the contact form returns a friendly
"not configured yet" error instead of silently failing.

## Not yet wired up

Two things were requested but need decisions/credentials this doc doesn't have, so they aren't
built yet:
- **cal.com bookings → email + Google Calendar.** cal.com already has native Google Calendar sync
  and its own booking-confirmation emails; the open question is whether to just embed a cal.com
  booking page and rely on that, or build custom cal.com webhook handling to route through Resend
  and a separate Google Calendar API write.
- **Newsletter signups → notification.** The signup form posts straight to Mailchimp, so this site
  never sees the event. Getting notified would mean either a Mailchimp webhook, or moving off
  Mailchimp onto Resend Audiences (see §7 above).

Both need real credentials (Google Calendar OAuth/service-account, cal.com API key/webhook secret)
and an explicit choice on the two options above before they can be built.
