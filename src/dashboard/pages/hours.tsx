import { useMemo } from 'react';
import { awayNow, type Hours } from '../../core/hours.ts';
import { Field, Switch, Text } from '../ui.tsx';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Where the weekend is Friday and Saturday. */
const FRIDAYS = /^Asia\/(Dhaka|Kuwait|Riyadh|Bahrain|Qatar|Baghdad|Amman|Muscat|Aden)$|^Africa\/(Cairo|Khartoum|Tripoli|Algiers)$/;
const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export const firstHours = (): Hours => {
  const zone = here();
  const off = FRIDAYS.test(zone) ? [5, 6] : [0, 6];
  return { on: false, zone, days: DAYS.map((_, i) => (off.includes(i) ? null : ['09:00', '18:00'])), until: '', note: '' };
};
const said = (iso: string) => new Date(iso).toLocaleString('en', { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
/** One line on whether someone is there, for the list of settings. */
export const hoursNow = (h?: Hours) => {
  if (!h?.on) return 'Not set, so visitors are not told';
  const a = awayNow(h, new Date());
  return !a ? 'You are open now' : a.until ? `Away until ${new Date(a.until).toLocaleString('en', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Away';
};

export const HoursPart = ({ now: h = firstHours(), set }: { now?: Hours; set: (h: Hours) => void }) => {
  const zones = useMemo(() => { const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []; return [...new Set([h.zone, here(), 'UTC', ...all])].sort(); }, [h.zone]);
  const day = (i: number, v: [string, string] | null) => set({ ...h, days: h.days.map((d, j) => (j === i ? v : d)) });
  const last = h.days.find(Boolean) ?? ['09:00', '18:00'];
  const a = awayNow(h, new Date());
  return (
    <section className="form">
      <h2>Opening hours</h2>
      <p className="hint under-title">Your bots answer at any hour. These are the hours for people, so that a visitor who asks for one at night knows when you are back.</p>
      <Switch label="Tell visitors when we are away" hint="They read it with their ticket, in their own language and on their own clock. Your bots know it too." on={h.on} set={(on) => set({ ...h, on })} />
      {h.on && <>
        <p className="notice" role="status">{!a ? 'You are open now, so visitors are told nothing.' : a.until ? `You are away now. Visitors read that you are back on ${said(a.until)}.` : 'You are away now.'}</p>
        <Field label="Time zone">{(x) => <select id={x} value={h.zone} onChange={(e) => set({ ...h, zone: e.target.value })}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</select>}</Field>
        <fieldset className="hours"><legend>Hours</legend>{DAYS.map((name, i) => { const d = h.days[i]; return (
          <div key={name}><label><input type="checkbox" checked={!!d} onChange={() => day(i, d ? null : [last[0], last[1]])} /><span>{name}</span></label>
            {d ? <span className="fromto"><input type="time" required aria-label={`${name}, from`} value={d[0]} onChange={(e) => e.target.value && day(i, [e.target.value, d[1]])} />to<input type="time" required aria-label={`${name}, to`} value={d[1]} onChange={(e) => e.target.value && day(i, [d[0], e.target.value])} />{d[1] <= d[0] && <i>the next day</i>}</span> : <i>Closed</i>}</div>); })}</fieldset>
        <Field label="Last day of a break" hint="For a holiday. Nobody is there up to and with this day, whatever the hours say. Leave it empty when there is none.">{(x) => <input id={x} type="date" className="short" value={h.until} onChange={(e) => set({ ...h, until: e.target.value })} />}</Field>
        <Text label="Your message" hint="Optional. It stands under the time you are back, as you write it here." value={h.note} set={(note) => set({ ...h, note })} max={300} placeholder="For anything urgent, call the lab." />
      </>}
    </section>
  );
};
