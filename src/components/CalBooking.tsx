"use client"

import { useEffect } from "react"
import { getCalApi } from "@calcom/embed-react"

// Public — this is embedded client-side, so it can't be a secret regardless.
// Format: "your-cal-username" or "your-cal-username/event-slug".
// See CALENDAR.md for setup. Renders nothing until this is set.
const CAL_LINK = process.env.NEXT_PUBLIC_CALCOM_LINK

/**
 * "Book a call" trigger using cal.com's official embed (native popup UI,
 * native Google Calendar sync, native confirmation emails — none of that is
 * reimplemented here, see CALENDAR.md for why).
 */
export function CalBooking() {
  useEffect(() => {
    if (!CAL_LINK) return
    ;(async () => {
      const cal = await getCalApi()
      cal("ui", { theme: "auto" })
    })()
  }, [])

  if (!CAL_LINK) return null

  return (
    <button
      type="button"
      data-cal-link={CAL_LINK}
      data-cal-config={JSON.stringify({ theme: "auto" })}
      style={{
        width: "100%",
        padding: "12px 24px",
        borderRadius: "var(--radius-m, 8px)",
        border: "1px solid var(--neutral-alpha-medium, #ccc)",
        background: "transparent",
        cursor: "pointer",
        font: "inherit",
      }}
    >
      Book a call
    </button>
  )
}
