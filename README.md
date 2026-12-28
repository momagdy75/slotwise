# Slotwise

Appointment booking for a small shop. Two people can't get the same time, and days when the clocks change work correctly.

<img src="docs/booking.png" width="420" alt="Slotwise booking page with services, days and free times">

The shop, a barbershop in Alexandria, is made up.

## The two hard parts

**Double booking.** Checking that a time is free and then saving it leaves a gap in which someone else can book. Here both happen in [one SQL statement](server/app.ts), which inserts only if nothing overlaps. A test sends 50 requests for the same time and expects exactly one booking and 49 polite refusals.

**Clock changes.** On the night clocks go forward, 02:30 doesn't exist. When they go back, it happens twice. Opening hours are stored as local time and converted for each date, so a shop open from midnight to six offers five hours on the short night and seven on the long one. That is tested too, with no date library.

The server also refuses times it never offered, whatever the browser sends.

## Run it

```bash
npm install
npm run build
npm start          # http://localhost:3000
```

For development, run `npm run dev:server` and `npm run dev:web` in two terminals. `npm test` runs the tests. Node 22.18 or later is needed, because the server uses built-in SQLite and runs TypeScript directly.

Services and opening hours are at the top of [`server/app.ts`](server/app.ts).

## Limits

There is one calendar, with no staff accounts or reminders. Names and phone numbers are stored so the shop can call, but there is no screen for the shop yet, and nothing deletes old bookings.

Built with TypeScript, Hono, React and SQLite. MIT licensed.
