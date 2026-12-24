// Counts what the bots did, day by day: chats, who solved them, tokens and what those cost.

import { gist } from './attach.ts';
import type { Store } from './store.ts';
import type { Basis, Conversation, DayCount, Price, Settings, Usage } from './types.ts';

/** What one call to a provider took. Tokens from its cache are counted apart, because they cost less. */
export interface Tokens { in: number; out: number; read: number; write: number }

export const NO_TOKENS: Tokens = { in: 0, out: 0, read: 0, write: 0 };
const KEYS = ['in', 'out', 'read', 'write'] as const;
const whole = (n: unknown) => (Number.isFinite(n) && Number(n) > 0 ? Math.round(Number(n)) : 0);

type Who = Usage['who'];
export interface Call { on: string; model: string; botId: string; who: Who; plan: boolean }

const useId = (day: string, c: Call) => [day, c.on, c.model, c.botId, c.who].join('|');
const bump = (store: Store, day: string, c: Call, by: Partial<Usage>) => {
  const id = useId(day, c);
  const old = store.get('usage', id) ?? { id, day, ...c, calls: 0, replies: 0, ...NO_TOKENS };
  store.put('usage', { ...old, ...Object.fromEntries(Object.entries(by).map(([k, v]) => [k, (old[k as 'calls'] ?? 0) + Number(v)])) });
};
export const addTokens = (store: Store, day: string, c: Call, t: Tokens) => bump(store, day, c, { calls: 1, ...Object.fromEntries(KEYS.map((k) => [k, whole(t[k])])) });
/** The same tokens, on the chat they were for. */
export const addToChat = (store: Store, id: string, t: Tokens) => {
  const c = store.get('conversations', id);
  if (!c || c.own) return;
  const old = c.used ?? NO_TOKENS;
  store.put('conversations', { ...c, used: { in: old.in + whole(t.in), out: old.out + whole(t.out), read: old.read + whole(t.read), write: old.write + whole(t.write) } });
};
export const allTokens = (t: Tokens) => t.in + t.out + t.read + t.write;
export const addReply = (store: Store, day: string, c: Call) => bump(store, day, c, { replies: 1 });

/** In dollars. Tokens from the cache cost the same as others until the owner says otherwise. */
export const costOf = (t: Tokens, p: Price) => (t.in * p.in + t.out * p.out + t.read * (p.read ?? p.in) + t.write * (p.write ?? p.in)) / 1e6;

/** One chat, as numbers that say nothing about who it was. */
export const countOf = (c: Conversation): DayCount => {
  const by: DayCount['by'] = {};
  let yes = 0;
  let no = 0;
  for (const m of c.messages) {
    const k = m.from === 'person' ? 'person' : m.from === 'bot' ? m.basis : undefined;
    if (k) by[k] = (by[k] ?? 0) + 1;
    if (m.helped === true) yes++;
    if (m.helped === false) no++;
  }
  const day = c.createdAt.slice(0, 10);
  const person = !!c.ticket || c.status === 'waiting' || c.status === 'person' || !!by.person;
  return { id: `${day}|${c.botId}`, day, botId: c.botId, chats: 1, person: person ? 1 : 0, yes, no, by };
};
const join = (a: DayCount, b: DayCount): DayCount => {
  const by = { ...a.by };
  for (const [k, v] of Object.entries(b.by)) by[k as Basis] = (by[k as Basis] ?? 0) + v;
  return { ...a, chats: a.chats + b.chats, person: a.person + b.person, yes: a.yes + b.yes, no: a.no + b.no, by };
};
const counts = (c: Conversation) => !c.own && c.messages.some((m) => m.from === 'visitor');

/** Keeps the numbers of a chat that is about to be deleted. */
export const keepCount = (store: Store, c: Conversation) => {
  if (!counts(c)) return;
  const n = countOf(c);
  const old = store.get('counts', n.id);
  store.put('counts', old ? join(old, n) : n);
};

export interface Totals extends Tokens {
  chats: number;
  /** Chats that went to a person. */
  person: number;
  yes: number;
  no: number;
  /** Replies written by a model. */
  replies: number;
  /** In dollars, for the models that have a price. */
  cost: number;
}
export interface Analytics {
  since: string;
  days: ({ day: string } & Totals)[];
  total: Totals;
  /** The same number of days before that. */
  before: Totals;
  by: Record<Basis | 'person', number>;
  bots: ({ id: string } & Totals)[];
  models: ({ on: string; model: string; plan: boolean; calls: number; price: Price | null } & Totals)[];
  /** Tokens of an average reply to a visitor, or null while there is none. */
  reply: Tokens | null;
  /** Tokens by what they were for: visitors, the owner's own chats, help with writing. */
  who: Record<Who, number>;
  /** The chats begun in this time that took the most tokens. */
  top: { id: string; visitor: string; botId: string; asked: string; at: string; tokens: number }[];
}

const zero = (): Totals => ({ chats: 0, person: 0, yes: 0, no: 0, replies: 0, cost: 0, ...NO_TOKENS });
const addCount = (t: Totals, n: DayCount) => { t.chats += n.chats; t.person += n.person; t.yes += n.yes; t.no += n.no; };
const DAY = 864e5;

export const analyse = (store: Store, s: Settings, length: number, now: string): Analytics => {
  const end = Date.parse(now.slice(0, 10));
  const dayAt = (i: number) => new Date(end - i * DAY).toISOString().slice(0, 10);
  const since = dayAt(length - 1);
  const earlier = dayAt(2 * length - 1);
  const days = new Map(Array.from({ length }, (_, i) => [dayAt(length - 1 - i), zero()]));
  const bots = new Map<string, Totals>();
  const models = new Map<string, Analytics['models'][number]>();
  const by: Analytics['by'] = { knowledge: 0, skill: 0, page: 0, general: 0, none: 0, chat: 0, person: 0 };
  const total = zero();
  const before = zero();
  const mine = zero();
  const who: Analytics['who'] = { visitors: 0, owner: 0, writing: 0 };
  const bot = (id: string) => bots.get(id) ?? bots.set(id, zero()).get(id)!;

  for (const n of [...store.list('counts'), ...store.list('conversations').filter(counts).map(countOf)]) {
    if (n.day < earlier) continue;
    if (n.day < since) { addCount(before, n); continue; }
    for (const t of [total, days.get(n.day), bot(n.botId)]) if (t) addCount(t, n);
    for (const [k, v] of Object.entries(n.by)) by[k as Basis] += v;
  }
  for (const u of store.list('usage')) {
    if (u.day < earlier) continue;
    const price = u.plan ? null : (s.prices?.[u.model] ?? null);
    const add = (t: Totals) => {
      for (const k of KEYS) t[k] += u[k];
      t.replies += u.replies;
      if (price) t.cost += costOf(u, price);
    };
    if (u.day < since) { add(before); continue; }
    add(total);
    who[u.who] += allTokens(u);
    const d = days.get(u.day);
    if (d) add(d);
    if (u.botId) add(bot(u.botId));
    if (u.who === 'visitors') add(mine);
    const key = `${u.on}|${u.model}`;
    const m = models.get(key) ?? models.set(key, { on: u.on, model: u.model, plan: u.plan, calls: 0, price, ...zero() }).get(key)!;
    m.calls += u.calls;
    add(m);
  }
  const top = store.list('conversations').filter((c) => counts(c) && c.used && c.createdAt.slice(0, 10) >= since)
    .map((c) => ({ id: c.id, visitor: c.visitor, botId: c.botId, asked: gist(c.messages.find((m) => m.from === 'visitor')!).slice(0, 90), at: c.updatedAt, tokens: allTokens(c.used!) }))
    .sort((a, b) => b.tokens - a.tokens).slice(0, 5);
  const each = (n: number) => Math.round(n / mine.replies);
  return {
    since, total, before, by, who, top,
    days: [...days].map(([day, t]) => ({ day, ...t })),
    bots: [...bots].map(([id, t]) => ({ id, ...t })).sort((a, b) => b.chats - a.chats),
    models: [...models.values()].sort((a, b) => b.in + b.read - a.in - a.read),
    reply: mine.replies ? { in: each(mine.in), out: each(mine.out), read: each(mine.read), write: each(mine.write) } : null,
  };
};

/** One line of a public price list, in dollars for a million tokens. */
export interface Listed extends Price { id: string; name: string }

/** A name without its maker, its date and its dots, so that the same model is found under every spelling. */
const bare = (id: string) => id.toLowerCase().replace(/^.*\//, '').replace(/:.*$/, '').replace(/[-@]20\d{2}-?\d{2}-?\d{2}$/, '').replace(/-latest$/, '').replace(/[._]/g, '-');
export const priceFor = (list: Listed[], model: string): Price | null => {
  const hit = list.find((x) => x.id === model) ?? list.find((x) => !x.id.includes(':') && bare(x.id) === bare(model));
  return hit ? { in: hit.in, out: hit.out, ...(hit.read !== undefined && { read: hit.read }), ...(hit.write !== undefined && { write: hit.write }) } : null;
};
