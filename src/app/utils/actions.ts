"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { sendEmail } from "@/lib/resend"
import { contactConfirmationHtml, contactNotificationHtml } from "@/lib/email-templates"
import { createCalendarEvent } from "@/lib/google-calendar"

const contactFormSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  subject: z.string().min(5),
  message: z.string().min(10),
})

export async function sendContactForm(data: z.infer<typeof contactFormSchema>) {
  // Validate the form data
  const validatedFields = contactFormSchema.safeParse(data)

  if (!validatedFields.success) {
    return { success: false, error: "Invalid form data" }
  }

  const { name, email, subject, message } = validatedFields.data

  const notifyTo = process.env.CONTACT_NOTIFICATION_EMAIL || process.env.MANAGER_EMAIL
  if (!notifyTo) {
    console.error(
      "CONTACT_NOTIFICATION_EMAIL (or MANAGER_EMAIL) is not set — contact form email was not sent. See RESEND.md."
    )
    return { success: false, error: "Contact form isn't fully configured yet. Please try again later." }
  }

  try {
    // Notify the site owner. This one must succeed for the submission to
    // count as delivered.
    await sendEmail({
      to: notifyTo,
      subject: `New contact form message: ${subject}`,
      html: contactNotificationHtml({ name, email, subject, message }),
      replyTo: email,
      tags: [{ name: "category", value: "contact-form" }],
    })
  } catch (error) {
    console.error("Failed to send contact form notification email:", error)
    return { success: false, error: "Failed to send your message. Please try again later." }
  }

  // Best-effort confirmation back to the sender — its failure shouldn't
  // fail a submission that already reached the owner.
  try {
    await sendEmail({
      to: email,
      subject: "Thanks for reaching out",
      html: contactConfirmationHtml({ name }),
      tags: [{ name: "category", value: "contact-form-confirmation" }],
    })
  } catch (error) {
    console.error("Failed to send contact form confirmation email:", error)
  }

  // Best-effort calendar entry so a contact-form message shows up alongside
  // cal.com bookings. No-ops (with a warning) until Google Calendar is
  // configured — see CALENDAR.md — and never fails the submission.
  try {
    const now = new Date()
    await createCalendarEvent({
      summary: `Contact form: ${subject}`,
      description: `From: ${name} <${email}>\n\n${message}`,
      start: now,
      end: new Date(now.getTime() + 15 * 60 * 1000),
    })
  } catch (error) {
    console.error("Failed to create Google Calendar entry for contact form message:", error)
  }

  revalidatePath("/contact")
  return { success: true }
}
