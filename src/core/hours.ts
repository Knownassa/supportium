import { Refuse, text } from './check.ts';

/** When someone from the team is there to answer. */
export interface Hours {
  on: boolean;
  /** The clock the times are on, such as Asia/Dhaka. */
  zone: string;
  /** From and to for each day, Sunday first. Nothing on a day off. A time to that is before from ends on the next day. */
  days: ([string, string] | null)[];
  /** The last day away, such as 2027-01-03. Empty when nobody is on a break. */
  until: string;
  /** The owner's own words for visitors while everyone is away. */
  note: string;
}

const DAY = 864e5;
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

/** What the wall clock shows in a zone, as if it were UTC. */
const wall = (at: number, zone: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
};
/** The moment when the wall clock in a zone shows this. */
const moment = (shown: number, zone: string) => {
  let at = shown;
  // Twice, because the clock may change between the first guess and the right one.
  for (let i = 0; i < 2; i++) at += shown - wall(at, zone);
  return at;
};

/** Null while someone is there. Otherwise when they are back, which is empty when nobody says. */
export const awayNow = (h: Hours | undefined, now: Date): { until: string } | null => {
  if (!h?.on) return null;
  const local = wall(now.getTime(), h.zone);
  const today = local - (local % DAY);
  const last = h.until ? Date.parse(`${h.until}T00:00:00Z`) : -Infinity;
  /** Every stretch of time that someone is there, from yesterday to a week after the break. */
  const from = Math.max(today, last + DAY);
  for (let d = Math.min(today - DAY, from); d <= from + 7 * DAY; d += DAY) {
    const day = h.days[new Date(d).getUTCDay()];
    if (!day || d <= last) continue;
    const start = d + minutes(day[0]) * 6e4;
    const end = d + minutes(day[1]) * 6e4 + (minutes(day[1]) <= minutes(day[0]) ? DAY : 0);
    if (local >= start && local < end) return null;
    if (start > local) return { until: new Date(moment(start, h.zone)).toISOString() };
  }
  return { until: '' };
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const readHours = (v: unknown, now: Date): Hours => {
  const h = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const zone = text(h.zone, 60, 'Time zone') || 'UTC';
  try {
    wall(0, zone);
  } catch {
    throw new Refuse(400, 'That time zone is not known here.');
  }
  const days = Array.from({ length: 7 }, (_, i): [string, string] | null => {
    const d = Array.isArray(h.days) ? h.days[i] : null;
    if (!Array.isArray(d)) return null;
    if (!TIME.test(String(d[0])) || !TIME.test(String(d[1]))) throw new Refuse(400, 'Write each time as hours and minutes, such as 09:00.');
    return [String(d[0]), String(d[1])];
  });
  if (h.on === true && !days.some(Boolean)) throw new Refuse(400, 'Pick at least one day when someone is there.');
  const until = text(h.until, 10, 'Last day away');
  if (until && (!/^\d{4}-\d\d-\d\d$/.test(until) || Number.isNaN(Date.parse(until)))) throw new Refuse(400, 'Write the last day away as a date.');
  return { on: h.on === true, zone, days, until: until && Date.parse(`${until}T00:00:00Z`) + 2 * DAY > now.getTime() ? until : '', note: text(h.note, 300, 'Your message') };
};

/** For a model: that nobody is there, and when someone is. */
export const inShort = (h: Hours | undefined, now: Date) => {
  const away = awayNow(h, now);
  if (!away || !h) return '';
  const back = away.until && new Intl.DateTimeFormat('en-GB', { timeZone: h.zone, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(away.until));
  return `Nobody from the team is here right now.${back ? ` They are back on ${back} (${h.zone}).` : ''} Say so when you bring in a person, and never promise an answer before then.${h.note ? ` The team says: ${h.note}` : ''}`;
};
