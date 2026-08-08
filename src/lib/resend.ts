import { Resend } from 'resend';

// Lazily construct the client so a missing RESEND_API_KEY only breaks the
// code path that actually tries to send mail, not every import of this
// module (route handlers, server actions, build-time page collection, etc).
let client: Resend | null = null;

function getClient(): Resend {
  if (!client) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw new Error(
        'RESEND_API_KEY environment variable is required to send email. ' +
          'Get one from https://resend.com/api-keys and add it to .env.local.',
      );
    }
    client = new Resend(apiKey);
  }
  return client;
}

// Sender address must come from a domain verified in Resend (see RESEND.md).
// Falls back to Resend's shared onboarding sender, which only delivers to
// the account owner's own inbox — fine for local testing, not for real use.
const DEFAULT_FROM = process.env.RESEND_FROM_EMAIL || 'Portfolio <onboarding@resend.dev>';

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
  tags?: { name: string; value: string }[];
}

/**
 * Send a transactional email via Resend.
 * Throws on failure — callers decide whether that should fail the request,
 * be swallowed as best-effort, or be retried.
 */
export async function sendEmail({ to, subject, html, replyTo, tags }: SendEmailOptions) {
  const resend = getClient();

  const { data, error } = await resend.emails.send({
    from: DEFAULT_FROM,
    to: Array.isArray(to) ? to : [to],
    subject,
    html,
    replyTo,
    tags,
  });

  if (error) {
    throw new Error(`Resend failed to send email: ${error.message}`);
  }

  return data;
}
