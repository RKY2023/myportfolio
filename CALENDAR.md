# Contact channels → notifications + Google Calendar

Setup for the three "someone is trying to reach me" channels: cal.com bookings, the contact form,
and newsletter signups. None of this activates until the env vars below are set — every piece is
built to degrade gracefully (skip + log a warning) when its credentials are missing, so the site
keeps working either way.

## 1. cal.com bookings

**Decision made:** embed cal.com's own booking widget and rely on cal.com's native Google Calendar
sync and native confirmation emails, rather than building a custom webhook → our own calendar
write. cal.com already does both of those well; duplicating them would just be two systems that
can drift out of sync.

Setup:
1. Create a cal.com account (or use an existing one) and connect your Google Calendar to it from
   cal.com's own dashboard (Settings → Apps → Google Calendar) — this is where the "syncs to your
   calendar" behavior actually comes from, not from this codebase.
2. Set `NEXT_PUBLIC_CALCOM_LINK` to your booking link, e.g. `your-username` or
   `your-username/30min`.
3. That's it — `src/components/CalBooking.tsx` renders a "Book a call" button on `/contact` that
   opens cal.com's popup embed. It renders nothing (returns `null`) if the env var isn't set.

**CSP note:** `next.config.mjs` now allow-lists `https://app.cal.com` in `script-src` (loads
cal.com's embed script) and `https://cal.com` + `https://app.cal.com` in `frame-src` (the popup is
an iframe to cal.com's booking page). Without a live cal.com account to test against, this hasn't
been visually verified end-to-end — if the popup fails to open once you set `NEXT_PUBLIC_CALCOM_LINK`,
check the browser console for a CSP violation and widen the relevant directive.

## 2. Contact form → Google Calendar

The contact form already sends you an email via Resend (see `RESEND.md`). This adds a best-effort
calendar entry alongside it — see §4 for the Google Calendar credentials this needs. If they're not
set, the contact form still works normally; it just skips the calendar entry (logs a warning).

## 3. Newsletter signups → notification + Google Calendar

The newsletter form (`src/components/Mailchimp.tsx`) posts directly to Mailchimp's own embedded-form
endpoint — this site never sees that submission happen. To get notified, Mailchimp needs to be
configured to call back into this site via a webhook:

1. In Mailchimp: **Audience → (your audience) → Manage Audience → Settings → Webhooks → Create New
   Webhook**.
2. Callback URL: `https://yourdomain.com/api/webhooks/mailchimp`
3. Events: check **Subscribes** (uncheck the others unless you want them too — this handler ignores
   any event type other than `subscribe`).
4. Save. Mailchimp will send a `GET` to the URL to confirm it's reachable — the route handles that.
5. Copy the **signing secret** Mailchimp shows *once* at creation time — it cannot be retrieved
   later. Set it as `MAILCHIMP_WEBHOOK_SECRET`.

Without `MAILCHIMP_WEBHOOK_SECRET` set, the endpoint still works but accepts requests without
verifying they actually came from Mailchimp (logged as a warning each time) — set it before relying
on this in production, since the URL is public.

On a verified `subscribe` event, `src/app/api/webhooks/mailchimp/route.ts` sends you a notification
email via Resend and (if configured) creates a calendar entry — same best-effort pattern as the
contact form.

## 4. Google Calendar credentials (used by #2 and #3)

Uses a service account (headless, no login/consent flow, no token refresh to manage) rather than
OAuth:

1. Google Cloud Console → create/select a project → **APIs & Services → Library** → enable the
   **Google Calendar API**.
2. **APIs & Services → Credentials → Create Credentials → Service Account.** Give it any name.
3. Open the new service account → **Keys → Add Key → Create new key → JSON**. This downloads a JSON
   file — treat it like a password.
4. From that JSON file:
   - `client_email` → `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `private_key` → `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (paste as-is, including the
     `-----BEGIN PRIVATE KEY-----...` header/footer; the code normalizes escaped `\n` sequences,
     which is how most env-var UIs — including Vercel's — end up storing multi-line values)
5. Open the target Google Calendar (the one you want entries written to) → **Settings and sharing →
   Share with specific people** → add the `client_email` from step 4 with **"Make changes to
   events"** permission.
6. Find the calendar's ID: same Settings page → **Integrate calendar → Calendar ID** (your primary
   calendar's ID is just your Gmail address; a secondary calendar gets a `...@group.calendar.google.com`
   ID). Set as `GOOGLE_CALENDAR_ID`.

## Environment variables

Add to `.env.local`, and to Vercel → Project Settings → Environment Variables for production:

```env
# cal.com (public — embedded client-side)
NEXT_PUBLIC_CALCOM_LINK=your-username/30min

# Google Calendar (service account)
GOOGLE_SERVICE_ACCOUNT_EMAIL=your-sa@your-project.iam.gserviceaccount.com
GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
GOOGLE_CALENDAR_ID=you@gmail.com

# Mailchimp webhook
MAILCHIMP_WEBHOOK_SECRET=whsec_...   # from Mailchimp's webhook creation screen
```

`CONTACT_NOTIFICATION_EMAIL` (or `MANAGER_EMAIL`) and `RESEND_API_KEY` / `RESEND_FROM_EMAIL` from
`RESEND.md` are also required for the notification emails in #2 and #3 to actually send.

## What's NOT built

- No calendar entry (or notification) for cal.com bookings themselves — intentional, see §1.
- No unsubscribe/profile-update handling in the Mailchimp webhook — only `subscribe` triggers
  anything; other event types return `{ ok: true, ignored: <type> }` without side effects.
- Nothing here has been tested against real cal.com/Mailchimp/Google Calendar accounts — the code
  degrades gracefully (skips + logs) when unconfigured, and the build passes, but the actual
  end-to-end behavior (does the cal.com popup open, does Mailchimp's signature format match, does
  the calendar event actually appear) needs verification once real credentials are in place.
