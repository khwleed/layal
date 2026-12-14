/** Generate and trigger a browser download of an iCalendar (.ics) file for planned Taraweeh sessions. */
export type CalendarEvent = {
  uid: string
  title: string
  description: string
  location?: string
  /** YYYY-MM-DD */
  date: string
  /** HH:MM (24h), defaults to 21:00 */
  startTime?: string | null
  /** Duration in minutes, defaults to 75 */
  durationMin?: number | null
}

function escapeIcs(s: string) {
  // Any line break (CRLF, CR or LF) becomes an escaped \n, and other control characters are dropped, so text from a
  // masjid's name or address can never start a new line (and so a new property or event) in the calendar file.
  return s
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '')
}

function toIcsDateTime(date: string, time: string, addMinutes = 0) {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 21, (mm || 0) + addMinutes, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`
}

export function buildIcs(events: CalendarEvent[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Layal//Taraweeh Schedule//EN',
    'CALSCALE:GREGORIAN',
  ]
  for (const ev of events) {
    const start = ev.startTime && /^\d{2}:\d{2}/.test(ev.startTime) ? ev.startTime.slice(0, 5) : '21:00'
    const dur = ev.durationMin && ev.durationMin > 0 ? ev.durationMin : 75
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeIcs(ev.uid)}@layal.app`,
      `DTSTART:${toIcsDateTime(ev.date, start, 0)}`,
      `DTEND:${toIcsDateTime(ev.date, start, dur)}`,
      `SUMMARY:${escapeIcs(ev.title)}`,
      `DESCRIPTION:${escapeIcs(ev.description)}`,
      ...(ev.location ? [`LOCATION:${escapeIcs(ev.location)}`] : []),
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export function downloadIcs(filename: string, events: CalendarEvent[]) {
  if (!events.length) return
  const blob = new Blob([buildIcs(events)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.ics') ? filename : `${filename}.ics`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
