import { toInstant, weekday } from './time.ts'

export interface Schedule {
  zone: string
  /** Opening periods by weekday, 0 for Sunday. */
  hours: Partial<Record<number, [open: string, close: string][]>>
  stepMinutes: number
}

export interface Busy {
  start: number
  end: number
}

const MINUTE = 60_000

/** Start times on a date that fit inside opening hours, are in the future and are free. */
export function freeSlots(schedule: Schedule, date: string, minutes: number, busy: Busy[], now: number): number[] {
  const slots: number[] = []
  for (const [open, close] of schedule.hours[weekday(date)] ?? []) {
    const from = toInstant(date, open, schedule.zone)
    const until = toInstant(date, close, schedule.zone)
    if (from === null || until === null) continue
    // Stepping through real time keeps every slot its full length on days when clocks change.
    for (let start = from; start + minutes * MINUTE <= until; start += schedule.stepMinutes * MINUTE) {
      const end = start + minutes * MINUTE
      if (start > now && !busy.some((b) => b.start < end && start < b.end)) slots.push(start)
    }
  }
  return slots
}
