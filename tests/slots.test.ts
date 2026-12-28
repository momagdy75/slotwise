import { expect, test } from 'vitest'
import { freeSlots } from '../server/slots.ts'
import type { Schedule } from '../server/slots.ts'
import { toInstant } from '../server/time.ts'

const utc = (text: string) => Date.parse(text)
const berlin = 'Europe/Berlin'
const shop = (hours: [string, string][]): Schedule => ({
  zone: berlin, stepMinutes: 60,
  hours: { 0: hours, 1: hours, 2: hours, 3: hours, 4: hours, 5: hours, 6: hours },
})

test('converts local time in winter and summer', () => {
  expect(toInstant('2026-01-15', '09:00', berlin)).toBe(utc('2026-01-15T08:00Z'))
  expect(toInstant('2026-07-15', '09:00', berlin)).toBe(utc('2026-07-15T07:00Z'))
})

test('a time skipped by the clock change does not exist', () => {
  expect(toInstant('2026-03-29', '02:30', berlin)).toBeNull()
})

test('a repeated time means the first one', () => {
  expect(toInstant('2026-10-25', '02:30', berlin)).toBe(utc('2026-10-25T00:30Z'))
})

test('the short and long days have the right number of hours', () => {
  const count = (date: string) => freeSlots(shop([['00:00', '06:00']]), date, 60, [], 0).length
  expect(count('2026-03-28')).toBe(6)
  expect(count('2026-03-29')).toBe(5)
  expect(count('2026-10-25')).toBe(7)
})

test('leaves out past, busy and too-short times', () => {
  const at = (time: string) => utc(`2026-01-15T${time}Z`)
  const open = shop([['09:00', '13:00']]) // 08:00 to 12:00 UTC
  expect(freeSlots(open, '2026-01-15', 60, [], at('08:30'))).toEqual([at('09:00'), at('10:00'), at('11:00')])
  expect(freeSlots(open, '2026-01-15', 90, [], 0)).toEqual([at('08:00'), at('09:00'), at('10:00')])
  // Touching a booking is fine. Overlapping it by a minute is not.
  const busy = [{ start: at('09:00'), end: at('10:01') }]
  expect(freeSlots(open, '2026-01-15', 60, busy, 0)).toEqual([at('08:00'), at('11:00')])
})
