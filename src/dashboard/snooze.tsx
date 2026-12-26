// Putting a ticket aside: when it comes back, and a word for whoever sees it first.
import { useEffect, useRef, useState } from 'react';
import { moment } from './client.ts';
import { Button, Icon } from './ui.tsx';

/** The usual times, in the clock of whoever picks. Mornings are at nine. */
export const times = (from = new Date()) => {
  const morning = (days: number) => { const d = new Date(from); d.setDate(d.getDate() + days); d.setHours(9, 0, 0, 0); return d; };
  return [['In 3 hours', new Date(from.getTime() + 3 * 3600e3)], ['Tomorrow', morning(1)], ['In 3 days', morning(3)], ['In a week', morning(7)]] as [string, Date][];
};
/** The value of a field for a date and a time, on this clock. */
const typed = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);

export const Snoozer = ({ put, close }: { put: (until: string, note: string) => Promise<unknown>; close: () => void }) => {
  const [note, setNote] = useState('');
  const [day, setDay] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => box.current?.querySelector('input')?.focus(), []);
  const pick = (d: Date) => { setBusy(true); void put(d.toISOString(), note).finally(() => setBusy(false)); };
  const own = day ? new Date(day) : null;
  return (
    <section className="snoozer" aria-label="Snooze this ticket" ref={box} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <header><h2>Snooze until</h2><Button icon="x" look="quiet" aria-label="Do not snooze" onClick={close} /></header>
      <p>If they write before then, it comes back at once, for the whole team.</p>
      <label><Icon name="lock" size={17} /><input value={note} maxLength={4000} placeholder="A note for your team, such as what you are waiting for" aria-label="A note for your team" autoComplete="off" onChange={(e) => setNote(e.target.value)} /></label>
      <div className="whens">{times().map(([name, d]) => <button key={name} type="button" disabled={busy} onClick={() => pick(d)}><b>{name}</b><i>{moment(d.toISOString()).replace(/^(today|tomorrow) at /, '').replace(' at ', ', ')}</i></button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); if (own && own.getTime() > Date.now()) pick(own); }}>
        <input type="datetime-local" value={day} min={typed(new Date())} aria-label="Another day and time" onChange={(e) => setDay(e.target.value)} />
        <Button type="submit" disabled={busy || !own || !(own.getTime() > Date.now())}>Snooze until then</Button>
      </form>
    </section>
  );
};
