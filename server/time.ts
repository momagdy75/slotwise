/** Wall-clock times in a named time zone, using only the platform's own zone data. */

const formatters = new Map<string, Intl.DateTimeFormat>()

function parts(at: number, zone: string) {
  let formatter = formatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    })
    formatters.set(zone, formatter)
  }
  const found = Object.fromEntries(formatter.formatToParts(at).map((p) => [p.type, p.value]))
  return { date: `${found.year}-${found.month}-${found.day}`, time: `${found.hour}:${found.minute}` }
}

/**
 * The instant when clocks in `zone` show this date and time, or null if they never do.
 * When clocks go forward, 02:30 may not exist. When they go back, it happens twice and
 * the first one is returned.
 */
export function toInstant(date: string, time: string, zone: string): number | null {
  const guess = Date.parse(`${date}T${time}:00Z`)
  if (Number.isNaN(guess)) return null
  const offsets = [guess - 86_400_000, guess + 86_400_000].map((at) => {
    const local = parts(at, zone)
    return Date.parse(`${local.date}T${local.time}:00Z`) - at
  })
  const matches = offsets
    .map((offset) => guess - offset)
    .filter((at) => {
      const local = parts(at, zone)
      return local.date === date && local.time === time
    })
  return matches.length ? Math.min(...matches) : null
}

/** 0 is Sunday. A calendar date has the same weekday everywhere. */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()

export const dateIn = (at: number, zone: string) => parts(at, zone).date
