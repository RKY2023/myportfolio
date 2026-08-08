import { JWT } from 'google-auth-library';

// Lazily constructed, and deliberately non-throwing when unconfigured: unlike
// Resend (required for the contact form to work at all), Google Calendar
// sync is a nice-to-have side effect. Callers should treat a `null` return
// as "not configured yet" and continue, not as an error.
let client: JWT | null = null;

function getClient(): JWT | null {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;

  if (!email || !privateKey) return null;

  if (!client) {
    client = new JWT({
      email,
      // Service-account private keys are usually pasted into env vars with
      // literal "\n" escapes rather than real newlines — normalize them.
      key: privateKey.replace(/\\n/g, '\n'),
      scopes: ['https://www.googleapis.com/auth/calendar.events'],
    });
  }

  return client;
}

export interface CalendarEventInput {
  summary: string;
  description?: string;
  start: Date;
  end: Date;
}

/**
 * Create an event on the configured Google Calendar (see CALENDAR.md for
 * setup: a service account JSON key, with that service account's email
 * invited as an editor on the target calendar).
 *
 * Returns null (after logging a warning) instead of throwing when Google
 * Calendar isn't configured, so callers can treat this as a best-effort side
 * effect — e.g. "also drop a calendar entry for this contact-form message"
 * — without it ever being able to fail the primary action.
 */
export async function createCalendarEvent(event: CalendarEventInput): Promise<unknown | null> {
  const jwt = getClient();
  const calendarId = process.env.GOOGLE_CALENDAR_ID;

  if (!jwt || !calendarId) {
    console.warn(
      'Google Calendar is not configured (GOOGLE_SERVICE_ACCOUNT_EMAIL / ' +
        'GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY / GOOGLE_CALENDAR_ID) — skipping calendar sync. ' +
        'See CALENDAR.md.',
    );
    return null;
  }

  const response = await jwt.request({
    url: `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
    method: 'POST',
    data: {
      summary: event.summary,
      description: event.description,
      start: { dateTime: event.start.toISOString() },
      end: { dateTime: event.end.toISOString() },
    },
  });

  return response.data;
}
