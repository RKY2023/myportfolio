# **My Portfolio**

## Features
### **SEO**
- Automatic open-graph and X image generation with next/og
- Automatic schema and metadata generation based on the content file

### **Design**
- Responsive layout optimized for all screen sizes
- Timeless design without heavy animations and motion
- Endless customization options through

### **Content**
- Render sections conditionally based on the content file
- Enable or disable pages for blog, work, gallery and about / CV
- Generate and display social links automatically
- Set up password protection for URLs

### **Localization**
- A localized version of Magic Portfolio is available with the next-intl library
- To use localization, switch to the 'i18n' branch

---

## Auto-Scheduled Seasonal Effects (12-Month Calendar)

Ambient full-viewport canvas effects automatically activate at **00:00 IST (`Asia/Kolkata`)** on each festival's start date and **automatically unmount (`null` — zero canvas, zero CPU)** at **00:00 IST** after the end date. Lunar Indian festival dates (Holi, Ganesh Chaturthi, Sharad Navratri, Diwali) are pre-scheduled accurately for **2026–2030** (Drik Panchang) with seasonal fallbacks for 2031+.

### Full 12-Month Schedule (IST)

| Month | Festival / Theme | Active Dates (auto-removes after end date) | Effect Style | Preview URL Param |
|---|---|---|---|---|
| **Jan** | New Year | **Dec 31 – Jan 3** | Rising champagne-gold/silver sparkles + gentle starbursts | `?effect=new-year` |
| **Feb** | Valentine's Day | **Feb 12 – Feb 15** | Soft translucent rose/crimson micro-hearts floating upward | `?effect=valentine` |
| **Mar** | Holi | **2026:** Mar 3–5 · **2027:** Mar 21–23 · **2028:** Mar 10–12 · **2029:** Feb 28–Mar 2 · **2030:** Mar 19–21 | Airy pastel gulal color-powder bokeh motes | `?effect=holi` |
| **Apr** | April Fools' Day | **Apr 1 – Apr 2** | Playful subtle multicolor tumbling confetti ribbons | `?effect=april-fools` |
| **May** | Workers' Day | **May 1 – May 2** | Warm amber & copper embers rising softly | `?effect=workers-day` |
| **Jun** | Environment & Summer Solstice | **Jun 5** & **Jun 20 – Jun 22** | Soft pulsing emerald/gold summer fireflies | `?effect=june-summer` |
| **Jul** | Monsoon Rain | **Jul 10 – Jul 25** | Crisp translucent silver-blue diagonal monsoon streaks | `?effect=july-monsoon` |
| **Aug** | Independence Day | **Aug 14 – Aug 16** | Saffron, white & India-green floating petals + blue glints | `?effect=independence-day` |
| **Sep** | Ganesh Chaturthi | **2026:** Sep 14–18 · **2027:** Sep 4–8 · **2028:** Aug 23–27 · **2029:** Sep 11–15 · **2030:** Sep 1–5 | Warm marigold-orange & golden temple petals | `?effect=ganesh-chaturthi` |
| **Oct** | Sharad Navratri | **2026:** Oct 11–19 · **2027:** Sep 30–Oct 8 · **2028:** Sep 19–27 · **2029:** Oct 8–16 · **2030:** Sep 28–Oct 6 | Swirling vermilion, fuchsia, purple & gold light motes | `?effect=navratri` |
| **Nov** | Diwali | **2026:** Nov 6–10 · **2027:** Oct 27–31 · **2028:** Oct 15–19 · **2029:** Nov 3–7 · **2030:** Oct 24–28 | Rising golden diya embers + gentle gold bokeh bursts | `?effect=diwali` |
| **Dec** | Christmas Snowfall | **Dec 15 – Dec 30** | 3-layer soft white winter snowfall | `?effect=christmas-snowfall` |

### Configuration & Preview
- **Config:** Toggle or tune in `src/app/resources/config.js` under `effects.seasonal` (`display`, `timeZone`, `density`, `forceEffect`).
- **Scheduler & Renderer:** `src/lib/seasonalSchedule.ts` and `src/components/SeasonalEffects.tsx`.
- **Live Preview:** Append `?effect=<id>` to any page URL (e.g. `https://www.rajkumaryd.in/?effect=diwali`), or `?effect=none` to preview the off-season state.
- **Accessibility & Performance:** Respects `prefers-reduced-motion: reduce`, includes a keyboard-accessible pause/play toggle in the corner when active, and auto-pauses when the browser tab is hidden.
