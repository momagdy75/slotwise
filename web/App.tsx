import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Booking } from '../server/app.ts'

interface Setup {
  services: { id: string; name: string; minutes: number }[]
  zone: string
  today: string
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init).catch(() => null)
  if (!response) throw new Error('Can’t reach the shop. Check your connection and try again.')
  const body = response.status === 204 ? null : await response.json()
  if (!response.ok) throw new Error(body.error)
  return body
}

export function App() {
  const [setup, setSetup] = useState<Setup | null>(null)
  const [service, setService] = useState('cut')
  const [date, setDate] = useState('')
  const [slots, setSlots] = useState<number[] | null>(null)
  const [start, setStart] = useState<number | null>(null)
  const [booking, setBooking] = useState<Booking | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api<Setup>('/api/services').then(
      (s) => {
        setSetup(s)
        setDate(s.today)
      },
      (e: Error) => setError(e.message),
    )
  }, [])

  const load = useCallback(async () => {
    if (!date) return
    setStart(null)
    try {
      setSlots(await api<number[]>(`/api/slots?service=${service}&date=${date}`))
    } catch (e) {
      setError((e as Error).message)
    }
  }, [service, date])

  useEffect(() => void load(), [load])

  if (!setup) return <main>{error || 'Loading'}</main>

  const show = (at: number, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: setup.zone, ...options }).format(at)
  const time = (at: number) => show(at, { hour: '2-digit', minute: '2-digit' })

  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setError('')
    try {
      setBooking(
        await api<Booking>('/api/bookings', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...fields, service, start }),
        }),
      )
    } catch (e) {
      setError((e as Error).message)
      await load()
    }
  }

  async function cancel(code: string) {
    try {
      await api(`/api/bookings/${code}`, { method: 'DELETE' })
      setBooking(null)
      await load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  if (booking) {
    return (
      <main className="done">
        <h1>See you {show(booking.start, { weekday: 'long' })} at {time(booking.start)}</h1>
        <p>{booking.service}, {show(booking.start, { dateStyle: 'long' })}. Your code is <b>{booking.code}</b>.</p>
        <button className="plain" onClick={() => cancel(booking.code)}>Cancel booking</button>
        <p role="alert">{error}</p>
      </main>
    )
  }

  const days = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(setup.today) + i * 86_400_000).toISOString().slice(0, 10),
  )
  const groups = [
    { name: 'Before 3 pm', slots: slots?.filter((s) => Number(show(s, { hour: '2-digit' })) < 15) ?? [] },
    { name: 'After 3 pm', slots: slots?.filter((s) => Number(show(s, { hour: '2-digit' })) >= 15) ?? [] },
  ]

  return (
    <main>
      <h1>Book your chair</h1>
      <p className="lead">Demo barbershop in Alexandria. Times are local to the shop.</p>

      <h2>Service</h2>
      <div className="services">
        {setup.services.map((s) => (
          <button key={s.id} aria-pressed={s.id === service} onClick={() => setService(s.id)}>
            <b>{s.name}</b> {s.minutes} min
          </button>
        ))}
      </div>

      <h2>Day</h2>
      <div className="days">
        {days.map((d) => (
          <button key={d} aria-pressed={d === date} onClick={() => setDate(d)}>
            {new Date(d).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })}
            <b>{Number(d.slice(8))}</b>
          </button>
        ))}
      </div>

      <h2>Time</h2>
      {slots?.length === 0 && <p>No free times on this day. Choose another one.</p>}
      {groups.map((group) => group.slots.length > 0 && (
        <div key={group.name}>
          <h3>{group.name}</h3>
          <div className="times">
            {group.slots.map((s) => (
              <button key={s} aria-pressed={s === start} onClick={() => setStart(s)}>{time(s)}</button>
            ))}
          </div>
        </div>
      ))}

      {start !== null && (
        <form onSubmit={book}>
          <label>Name<input name="name" required maxLength={80} autoComplete="name" /></label>
          <label>Phone<input name="phone" type="tel" required autoComplete="tel" /></label>
          <button className="primary">Book {time(start)}</button>
        </form>
      )}
      <p role="alert">{error}</p>
    </main>
  )
}
