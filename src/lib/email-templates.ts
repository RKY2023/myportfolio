/**
 * Plain HTML email templates. Kept as simple template-string builders rather
 * than React Email components to avoid pulling in the `@react-email`
 * dependency for two small emails — swap to React Email here if the
 * template set grows.
 */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface ContactFormFields {
  name: string;
  email: string;
  subject: string;
  message: string;
}

/** Notifies the site owner that someone submitted the contact form. */
export function contactNotificationHtml({ name, email, subject, message }: ContactFormFields): string {
  return `
    <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto;">
      <h2 style="margin-bottom: 4px;">New contact form message</h2>
      <p style="color: #666; margin-top: 0;">via your portfolio site</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <tr><td style="padding: 4px 0; color: #666;">Name</td><td style="padding: 4px 0;">${escapeHtml(name)}</td></tr>
        <tr><td style="padding: 4px 0; color: #666;">Email</td><td style="padding: 4px 0;">${escapeHtml(email)}</td></tr>
        <tr><td style="padding: 4px 0; color: #666;">Subject</td><td style="padding: 4px 0;">${escapeHtml(subject)}</td></tr>
      </table>
      <p style="white-space: pre-wrap; border-left: 3px solid #ddd; padding-left: 12px;">${escapeHtml(message)}</p>
      <p style="color: #999; font-size: 12px; margin-top: 24px;">Reply directly to this email to respond to ${escapeHtml(name)}.</p>
    </div>
  `;
}

/** Best-effort auto-reply confirming receipt to whoever submitted the form. */
export function contactConfirmationHtml({ name }: { name: string }): string {
  return `
    <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto;">
      <p>Hi ${escapeHtml(name)},</p>
      <p>Thanks for reaching out — I've received your message and will get back to you soon.</p>
    </div>
  `;
}
