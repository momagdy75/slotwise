import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { freeSlots } from './slots.ts'
import type { Busy, Schedule } from './slots.ts'
import { dateIn } from './time.ts'

export const services = [
  { id: 'cut', name: 'Haircut', minutes: 30 },
  { id: 'beard', name: 'Beard trim', minutes: 15 },
  { id: 'full', name: 'Haircut and beard', minutes: 45 },
] as const

const everyDay: [string, string][] = [['10:00', '14:00'], ['16:00', '21:00']]
export const schedule: Schedule = {
  zone: 'Africa/Cairo',
  hours: { 0: everyDay, 1: everyDay, 2: everyDay, 3: everyDay, 4: everyDay, 6: everyDay },
  stepMinutes: 15,
}

export interface Booking {
  code: string
  service: string
  start: number
  end: number
}

const MINUTE = 60_000
const MAX_DAYS_AHEAD = 60

export function createApp(database: string, now: () => number = Date.now) {
  const db = new DatabaseSync(database)
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS bookings (
      code TEXT PRIMARY KEY, service TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL,
      start INTEGER NOT NULL, end INTEGER NOT NULL CHECK (end > start)
    );
    CREATE INDEX IF NOT EXISTS bookings_by_start ON bookings (start);
  `)
  const app = new Hono()

  const busyOn = (date: string) => {
    const middle = Date.parse(`${date}T12:00:00Z`)
    return db
      .prepare('SELECT start, end FROM bookings WHERE start > ? AND start < ?')
      .all(middle - 36 * 60 * MINUTE, middle + 36 * 60 * MINUTE) as unknown as Busy[]
  }

  const isDate = (value: unknown): value is string =>
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

  app.get('/api/services', (c) => c.json({ services, zone: schedule.zone, today: dateIn(now(), schedule.zone) }))

  app.get('/api/slots', (c) => {
    const service = services.find((s) => s.id === c.req.query('service'))
    const date = c.req.query('date')
    if (!service || !isDate(date)) return c.json({ error: 'Choose a service and a date.' }, 400)
    return c.json(freeSlots(schedule, date, service.minutes, busyOn(date), now()))
  })

  app.post('/api/bookings', async (c) => {
    const body = await c.req.json<Record<string, unknown> | null>().catch(() => null)
    const service = services.find((s) => s.id === body?.service)
    const name = typeof body?.name === 'string' ? body.name.trim() : ''
    const phone = typeof body?.phone === 'string' ? body.phone.replace(/[\s()-]/g, '') : ''
    const start: unknown = body?.start
    if (!service || !Number.isSafeInteger(start)) return c.json({ error: 'Choose a service and a time.' }, 400)
    if (!name || name.length > 80) return c.json({ error: 'Enter your name.' }, 400)
    if (!/^\+?\d{8,15}$/.test(phone)) return c.json({ error: 'Enter a phone number with 8 to 15 digits.' }, 400)
    const at = start as number
    if (at > now() + MAX_DAYS_AHEAD * 24 * 60 * MINUTE) {
      return c.json({ error: `Bookings open ${MAX_DAYS_AHEAD} days ahead.` }, 400)
    }
    // The time must be one the shop offers, whatever the browser sent.
    if (!freeSlots(schedule, dateIn(at, schedule.zone), service.minutes, [], now()).includes(at)) {
      return c.json({ error: 'The shop is closed at that time.' }, 400)
    }
    const end = at + service.minutes * MINUTE
    const code = randomBytes(5).toString('hex')
    // Checking and inserting in one statement leaves no gap in which someone else can book.
    const saved = db
      .prepare(`INSERT INTO bookings (code, service, name, phone, start, end)
                SELECT ?, ?, ?, ?, ?, ?
                WHERE NOT EXISTS (SELECT 1 FROM bookings WHERE start < ? AND end > ?)`)
      .run(code, service.id, name, phone, at, end, end, at)
    if (saved.changes === 0) return c.json({ error: 'Someone just took that time. Choose another.' }, 409)
    return c.json({ code, service: service.name, start: at, end } satisfies Booking, 201)
  })

  // The code is the only key to a booking, and it returns no personal details.
  app.delete('/api/bookings/:code', (c) => {
    const gone = db.prepare('DELETE FROM bookings WHERE code = ? AND start > ?').run(c.req.param('code'), now())
    return gone.changes ? c.body(null, 204) : c.json({ error: 'No upcoming booking has that code.' }, 404)
  })

  return { app, db }
}
