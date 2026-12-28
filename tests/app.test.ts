import { expect, test } from 'vitest'
import { createApp } from '../server/app.ts'
import type { Booking } from '../server/app.ts'

// Sunday 11 January 2026, 08:00 in Cairo, two hours before opening.
const NOW = Date.parse('2026-01-11T06:00Z')
const at = (time: string) => Date.parse(`2026-01-11T${time}Z`)
const valid = { service: 'cut', start: at('08:00'), name: 'Mona', phone: '+20 100 000 0000' }

function setup() {
  const { app } = createApp(':memory:', () => NOW)
  const book = (change: object = {}) =>
    app.request('/api/bookings', { method: 'POST', body: JSON.stringify({ ...valid, ...change }) })
  const slots = async (service = 'cut') =>
    (await (await app.request(`/api/slots?service=${service}&date=2026-01-11`)).json()) as number[]
  return { app, book, slots }
}

test('a booked time and everything overlapping it disappears', async () => {
  const { book, slots } = setup()
  expect((await slots())[0]).toBe(at('08:00'))
  expect((await book()).status).toBe(201)
  expect((await slots())[0]).toBe(at('08:30'))
  expect((await slots('beard'))[0]).toBe(at('08:30'))
})

test('fifty people booking the same time get exactly one booking', async () => {
  const { book } = setup()
  const answers = await Promise.all(Array.from({ length: 50 }, () => book()))
  expect(answers.filter((r) => r.status === 201)).toHaveLength(1)
  expect(answers.filter((r) => r.status === 409)).toHaveLength(49)
})

test('a longer service cannot overlap a later booking', async () => {
  const { book } = setup()
  await book({ start: at('08:30') })
  expect((await book({ service: 'full', start: at('08:00') })).status).toBe(409)
  expect((await book({ service: 'cut', start: at('08:00') })).status).toBe(201)
})

test.each([
  [{ service: 'nope' }], [{ start: 'soon' }], [{ start: at('08:07') }], [{ start: at('12:15') }],
  [{ start: at('05:00') }], [{ start: at('08:00') + 90 * 86_400_000 }], [{ name: ' ' }], [{ phone: 'abc' }],
])('refuses %o', async (change) => {
  expect((await setup().book(change)).status).toBe(400)
})

test('cancelling frees the time', async () => {
  const { app, book, slots } = setup()
  const { code } = (await (await book()).json()) as Booking
  expect((await app.request(`/api/bookings/${code}`, { method: 'DELETE' })).status).toBe(204)
  expect((await slots())[0]).toBe(at('08:00'))
  expect((await app.request(`/api/bookings/${code}`, { method: 'DELETE' })).status).toBe(404)
})
