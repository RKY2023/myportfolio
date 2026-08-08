import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { sendEmail } from '@/lib/resend';
import { createCalendarEvent } from '@/lib/google-calendar';

// Signature verification uses node:crypto (HMAC + timingSafeEqual), which
// isn't available on the Edge runtime.
export const runtime = 'nodejs';

/**
 * Mailchimp pings this URL with GET once, when the webhook is first saved in
 * the Audience → Settings → Webhooks dashboard, to confirm it's reachable.
 * Must return 2xx or Mailchimp refuses to save the webhook.
 */
export async function GET() {
  return NextResponse.json({ ok: true });
}

/**
 * Handles Mailchimp's list webhook events (subscribe/unsubscribe/profile/
 * upemail/cleaned). Only 'subscribe' triggers a notification — see
 * CALENDAR.md for setup (webhook URL + optional signing secret).
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();

  const signingSecret = process.env.MAILCHIMP_WEBHOOK_SECRET;
  if (signingSecret) {
    const signatureHeader = request.headers.get('x-mailchimp-signature');
    if (!signatureHeader || !verifySignature(rawBody, signatureHeader, signingSecret)) {
      console.warn('Rejected Mailchimp webhook: missing or invalid X-Mailchimp-Signature');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }
  } else {
    // Mailchimp signing is opt-in (the secret is only shown once, at webhook
    // creation time) — without it we can't tell a real Mailchimp request
    // from a forged one hitting this public URL. Not treated as fatal since
    // the worst case is a fake "someone subscribed" notification email, not
    // a security compromise, but this should be configured for real use.
    console.warn(
      'MAILCHIMP_WEBHOOK_SECRET is not set — accepting Mailchimp webhook without signature ' +
        'verification. See CALENDAR.md.',
    );
  }

  // Mailchimp sends application/x-www-form-urlencoded with bracket-notation
  // keys (e.g. "data[email]") as literal flat key names, not nested JSON.
  const params = new URLSearchParams(rawBody);
  const type = params.get('type');

  if (type !== 'subscribe') {
    return NextResponse.json({ ok: true, ignored: type });
  }

  const email = params.get('data[email]');
  const listId = params.get('data[list_id]');
  if (!email) {
    return NextResponse.json({ error: 'Missing data[email]' }, { status: 400 });
  }

  const notifyTo = process.env.CONTACT_NOTIFICATION_EMAIL || process.env.MANAGER_EMAIL;
  if (notifyTo) {
    try {
      await sendEmail({
        to: notifyTo,
        subject: 'New newsletter subscriber',
        html: `<p>New newsletter signup: <strong>${escapeHtml(email)}</strong>${
          listId ? ` (list ${escapeHtml(listId)})` : ''
        }</p>`,
        tags: [{ name: 'category', value: 'newsletter-signup' }],
      });
    } catch (error) {
      console.error('Failed to send newsletter signup notification email:', error);
    }
  } else {
    console.warn('CONTACT_NOTIFICATION_EMAIL / MANAGER_EMAIL not set — skipping newsletter signup email.');
  }

  // Best-effort calendar entry, same pattern as the contact form.
  try {
    const now = new Date();
    await createCalendarEvent({
      summary: `Newsletter signup: ${email}`,
      start: now,
      end: new Date(now.getTime() + 15 * 60 * 1000),
    });
  } catch (error) {
    console.error('Failed to create Google Calendar entry for newsletter signup:', error);
  }

  return NextResponse.json({ ok: true });
}

/** Verifies X-Mailchimp-Signature, formatted as "t={timestamp},v1={hex_signature}". */
function verifySignature(rawBody: string, header: string, secret: string): boolean {
  const parts = Object.fromEntries(
    header.split(',').map((kv) => {
      const [k, v] = kv.split('=');
      return [k, v];
    }),
  );
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) return false;

  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const actualBuf = Buffer.from(signature, 'hex');
  if (expectedBuf.length !== actualBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
