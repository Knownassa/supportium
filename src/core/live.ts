// When a person takes over: tickets, the people of the team, and replies from Slack.

import type { Host } from './api.ts';
import { briefOf } from './brief.ts';
import { isEmail, markOf, Refuse, text } from './check.ts';
import { learn } from './learning.ts';
import { lines } from './lines.ts';
import { has } from './own.ts';
import { newId } from './store.ts';
import { clip } from './text.ts';
import type { Conversation, Message, Person, Settings, Ticket } from './types.ts';

/** What a visitor may know about someone from the team. */
export interface FaceOf { id: string; name: string; color: string; /** Changes when the picture does. Empty when there is none. */ photo: string }

/** Someone wrote in a ticket's thread in Slack. */
export interface SlackWords { channel: string; thread: string; user: string; text: string; ts: string }

export const OWNER = 'per_owner';
const COLORS = ['#3fb6c9', '#ff8a5c', '#c6de41', '#b79cf0', '#f2b63c', '#6fd3a2'];
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
const WRITING = 6000;

export const cleanPhoto = (v: unknown) => {
  const photo = text(v, 120_000, 'Picture');
  if (photo && !PHOTO.test(photo)) throw new Refuse(400, 'That picture could not be used. Try a JPG or a PNG.');
  return photo;
};
/** Slack reads these three as its own marks, such as a call to everyone in the channel. */
const safe = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

interface Tools {
  host: Host;
  now: () => string;
  settings: () => Settings;
  say: (c: Conversation, m: Omit<Message, 'id' | 'at'>) => Message;
  save: (c: Conversation) => Conversation;
  speak: (c: Conversation) => ReturnType<typeof lines>;
}

export const createLive = ({ host, now, settings, say, save, speak }: Tools) => {
  const { store } = host;

  // ------------------------------------------------------------- people

  const owner = (): Person => store.get('people', OWNER) ?? { id: OWNER, name: settings().company || 'The team', role: 'owner', color: COLORS[0], photo: '', createdAt: now(), updatedAt: now() };
  const person = (id?: string) => (id === OWNER ? owner() : id ? store.get('people', id) : undefined);
  const face = (p: Person): FaceOf => ({ id: p.id, name: p.name, color: p.color, photo: p.photo && markOf(p.photo) });
  /** The owner's name comes from their account, until they choose another for visitors. */
  const nameOwner = (name: string) => {
    if (name.trim() && !store.get('people', OWNER)) store.put('people', { ...owner(), name: name.trim().slice(0, 40) });
  };
  const nextColor = () => {
    const used = store.list('people').map((p) => p.color);
    return COLORS.find((c) => !used.includes(c) && c !== COLORS[0]) ?? COLORS[used.length % COLORS.length];
  };

  const saveMe = (me: Person, body: Record<string, any>) =>
    store.put('people', {
      ...me,
      name: text(body.name ?? me.name, 40, 'Name', true),
      photo: body.photo === undefined ? me.photo : cleanPhoto(body.photo),
      color: /^#[0-9a-f]{6}$/i.test(body.color) ? body.color : me.color,
      updatedAt: now(),
    });

  const invite = (p: Person) => {
    try {
      return host.team?.invite(p);
    } catch (e) {
      throw new Refuse(409, (e as Error).message);
    }
  };
  const team = (method: string, id: string | undefined, verb: string | undefined, body: Record<string, any>) => {
    if (method === 'POST' && !id) {
      const name = text(body.name, 40, 'Name', true);
      const email = text(body.email, 200, 'Email', true);
      if (!isEmail(email)) throw new Refuse(400, 'That email does not look right.');
      const all = store.list('people');
      if (all.some((p) => p.email?.toLowerCase() === email.toLowerCase())) throw new Refuse(409, 'Someone on your team has that email already.');
      if (all.length >= 50) throw new Refuse(400, 'Fifty people is the most.');
      const p: Person = { id: newId('per'), name, email, role: 'agent', color: nextColor(), photo: '', ...(host.team && { invited: true }), createdAt: now(), updatedAt: now() };
      const code = invite(p);
      store.put('people', p);
      return { person: p, code: code ?? '' };
    }
    const p = id ? store.get('people', id) : undefined;
    if (!p || p.role === 'owner') throw new Refuse(404, 'That person is not here any more.');
    if (method === 'POST' && verb === 'link' && p.role === 'agent') return { person: p, code: invite(p) ?? '' };
    if (method === 'DELETE') {
      host.team?.remove(p.id);
      store.remove('people', p.id);
      return {};
    }
    throw new Refuse(404, 'Nothing here.');
  };
  /** They opened their link and can log in now. */
  const arrived = (id: string, name: string) => {
    const p = store.get('people', id);
    if (!p) return;
    const { invited: _, ...rest } = p;
    store.put('people', { ...rest, name: name.trim().slice(0, 40) || p.name, updatedAt: now() });
  };

  // ------------------------------------------------------------- Slack

  // One message after another for each chat, so that the first one makes the thread the rest go into.
  const line = new Map<string, Promise<void>>();
  const toSlack = (id: string, words: string, first = false) => {
    const on = settings().slack;
    if (!on || !host.slack) return;
    const { slack } = host;
    const next: Promise<void> = (line.get(id) ?? Promise.resolve())
      .then(async () => {
        const c = store.get('conversations', id);
        if (!c || (!first && !c.slack)) return;
        const at = c.slack?.channel === on.channel ? c.slack : undefined;
        if (!at && !first) return;
        const ts = await slack.post(on.channel, words, at?.ts);
        const fresh = store.get('conversations', id);
        if (!at && fresh) store.put('conversations', { ...fresh, slack: { channel: on.channel, ts } });
      })
      .catch((e) => host.log?.(`Slack did not take it: ${(e as Error).message}`))
      .finally(() => {
        if (line.get(id) === next) line.delete(id);
      });
    line.set(id, next);
  };
  const quote = (s: string) => safe(clip(s.replace(/\*\*/g, ''), 1500)).split('\n').map((l) => `>${l}`).join('\n');

  const slackTicket = (c: Conversation, t: Ticket) => {
    const b = has(settings(), 'brief') ? briefOf(store, c) : null;
    const at = settings().notify?.link;
    toSlack(c.id, [
      `*Ticket #${t.number}* from ${safe(t.name || c.visitor)}${t.email ? `, ${safe(t.email)}` : ''}`,
      quote(t.about || b?.asked || 'They asked for a person.'),
      b?.said && `*The bot says:* ${safe(b.said)}`,
      !!b?.tried.length && `*Already tried:* ${safe(b.tried.join('. '))}`,
      b?.page && `*On the page:* ${safe(b.page)}`,
      at && `<${at}#inbox/${c.id}|Open the whole chat>`,
      'Reply in this thread, and the visitor reads it in the chat. `!done` marks it as solved. Anything else that starts with `!` stays between you.',
    ].filter(Boolean).join('\n'), true);
  };

  /** Someone in Slack becomes someone visitors can see. */
  const fromSlack = async (user: string): Promise<Person> => {
    const all = store.list('people');
    const known = all.find((p) => p.slack === user);
    if (known) return known;
    const found = await host.slack!.who(user).catch(() => ({ name: '', photo: '' }));
    const name = found.name.trim().slice(0, 40) || 'The team';
    // The same colleague may have a login here too.
    const same = [owner(), ...all].find((p) => !p.slack && p.name.toLowerCase() === name.toLowerCase());
    if (same) return store.put('people', { ...same, slack: user, photo: same.photo || found.photo, updatedAt: now() });
    return store.put('people', { id: newId('per'), name, role: 'slack', slack: user, color: nextColor(), photo: found.photo, createdAt: now(), updatedAt: now() });
  };

  // Slack sends a message again when an answer takes too long.
  const heard = new Set<string>();
  const hear = async (m: SlackWords) => {
    const key = `${m.channel}/${m.ts}`;
    if (heard.has(key) || m.channel !== settings().slack?.channel) return;
    heard.add(key);
    if (heard.size > 500) heard.delete(heard.values().next().value!);
    const id = store.list('conversations').find((c) => c.slack?.ts === m.thread && c.slack.channel === m.channel)?.id;
    const words = m.text.trim();
    if (!id || !words) return;
    const command = /^!(\w+)/.exec(words)?.[1].toLowerCase();
    if (words.startsWith('!') && !['done', 'solved', 'bot'].includes(command ?? '')) return;
    const who = await fromSlack(m.user);
    const c = store.get('conversations', id);
    if (!c) return;
    if (command === 'bot') back(c);
    else if (command) solve(c);
    else answer(c, who, clip(words, 4000), true);
  };

  const connectSlack = async (method: string, body: Record<string, any>) => {
    const { slack: _, ...s } = settings();
    if (method === 'DELETE') {
      host.slack?.forget();
      store.put('settings', s);
      return {};
    }
    if (method !== 'PUT') throw new Refuse(405, 'Not possible.');
    if (!host.slack) throw new Refuse(400, 'Slack works once Supportium runs on your own server.');
    const token = text(body.token, 300, 'Bot token', true);
    const secret = text(body.secret, 200, 'Signing secret', true);
    const channel = text(body.channel, 100, 'Channel', true);
    if (!/^xoxb-/.test(token)) throw new Refuse(400, 'The bot token starts with xoxb-. It is under OAuth & Permissions in your Slack app.');
    try {
      const slack = await host.slack.connect({ token, secret }, channel);
      const link = text(body.link, 300, 'Link');
      const fresh = settings();
      store.put('settings', { ...fresh, slack, notify: { on: !!fresh.notify?.on, link: /^https?:\/\//.test(link) ? link.replace(/#.*$/, '') : (fresh.notify?.link ?? '') } });
      return slack;
    } catch (e) {
      throw new Refuse(502, (e as Error).message);
    }
  };

  // ------------------------------------------------------------- tickets

  const ticketOf = (c: Conversation, t: Partial<Ticket> = {}) => {
    if (!c.ticket) {
      const s = settings();
      const number = (s.tickets ?? 0) + 1;
      store.put('settings', { ...s, tickets: number });
      const asked = c.messages.findLast((m) => m.from === 'visitor')?.text.replace(/\*\*/g, '') ?? '';
      c.ticket = { number, about: clip(asked, 300), name: '', email: '', at: now() };
    }
    for (const k of ['about', 'name', 'email'] as const) if (t[k]) c.ticket[k] = t[k];
    if (c.ticket.name) c.visitor = c.ticket.name;
    return c.ticket;
  };

  /** Someone waits for a person: tell the team once, wherever they asked to be told. */
  const waits = (c: Conversation, details?: Partial<Ticket>) => {
    if (c.own) return;
    const t = ticketOf(c, details);
    if (c.status === 'waiting' || c.status === 'person') return;
    c.status = 'waiting';
    slackTicket(c, t);
    const s = settings();
    if (!s.notify?.on || !host.notify) return;
    const b = has(s, 'brief') ? briefOf(store, c) : null;
    const link = s.notify.link ? `${s.notify.link}#inbox/${c.id}` : '';
    const words = [
      `Ticket #${t.number}: ${c.visitor} is waiting for a person${s.company ? ` at ${s.company}` : ''}.`,
      b ? `They asked: ${b.asked}` : t.about && `They asked: ${t.about}`,
      t.email && `Email: ${t.email}`,
      b?.page && `On the page: ${b.page}`,
      link,
    ];
    host.notify({ event: 'waiting', visitor: c.visitor, text: words.filter(Boolean).join('\n'), ...(link && { link }) }).catch((e) => host.log?.(`The notice did not go out: ${(e as Error).message}`));
  };

  const asksFirst = (c: Conversation) => settings().asks !== false && !c.ticket;
  /** The bot brings in a person. Usually the visitor fills in a ticket first. */
  const handOver = (c: Conversation, m: Message) => {
    if (c.own) return;
    if (!asksFirst(c)) return waits(c);
    m.ticket = 'asking';
    if (!m.ai) m.text = speak(c).ticket;
  };
  /** The visitor pressed "Talk to a person". */
  const ask = (c: Conversation) => {
    if (c.status === 'person' || c.status === 'waiting' || c.messages.some((m) => m.ticket === 'asking')) return;
    if (asksFirst(c)) return void say(c, { from: 'bot', botId: c.botId, basis: 'chat', text: speak(c).ticket, ticket: 'asking' });
    waits(c);
    say(c, { from: 'note', text: speak(c).ticketMade(c.ticket!.number) });
  };
  const fill = (c: Conversation, body: Record<string, any>) => {
    const name = text(body.name, 60, 'Name', true);
    const email = text(body.email, 200, 'Email', true);
    if (!isEmail(email)) throw new Refuse(400, 'That email does not look right.');
    const about = text(body.about, 1000, 'What it is about', true);
    for (const m of c.messages) if (m.ticket === 'asking') m.ticket = 'sent';
    waits(c, { name, email, about });
    say(c, { from: 'note', text: speak(c).ticketMade(c.ticket!.number) });
  };

  // ------------------------------------------------------------- the chat itself

  const writing = new Map<string, number>();
  const writes = (c: Conversation) => {
    if (writing.size > 500) writing.clear();
    writing.set(c.id, Date.parse(now()) + WRITING);
  };

  const join = (c: Conversation, who: Person) => {
    if (c.status === 'person' && c.personId === who.id) return false;
    ticketOf(c);
    // A form that nobody needs any more.
    for (const m of c.messages) if (m.ticket === 'asking') m.ticket = 'sent';
    c.status = 'person';
    c.personId = who.id;
    say(c, { from: 'note', personId: who.id, text: speak(c).joined(who.name) });
    return true;
  };
  const answer = (c: Conversation, who: Person, words: string, inSlack = false) => {
    join(c, who);
    say(c, { from: 'person', personId: who.id, text: words });
    writing.delete(c.id);
    save(c);
    if (!inSlack) toSlack(c.id, `*${safe(who.name)}:* ${safe(words)}`);
  };
  const solve = (c: Conversation) => {
    // What a person solved is worth keeping too, unless an article already covers it.
    const replies = c.messages.filter((m) => m.from === 'person');
    const first = c.messages.findIndex((m) => m.from === 'person');
    const asked = c.messages.slice(0, first).filter((m) => m.from === 'visitor');
    if (replies.length && asked.length && c.status !== 'solved') {
      const linked = c.messages.map((m) => m.suggestionId).findLast(Boolean);
      const known = linked ? store.get('suggestions', linked) : undefined;
      learn(store, now(), {
        kind: 'answer',
        question: known?.question ?? asked.at(-1)!.text.replace(/\*\*/g, ''),
        title: known?.title,
        body: replies.map((m) => m.text).join('\n\n'),
        basis: 'person',
        botId: c.botId,
        conversationId: c.id,
      });
    }
    if (c.status !== 'solved') toSlack(c.id, 'Marked as solved.');
    c.status = 'solved';
    save(c);
  };
  const back = (c: Conversation) => {
    const bot = store.get('bots', c.botId)?.name ?? 'The bot';
    c.status = 'bot';
    say(c, { from: 'note', text: speak(c).back(bot) });
    save(c);
    toSlack(c.id, `${safe(bot)} is answering again.`);
  };
  /** The visitor wrote while a person is wanted or in charge. */
  const tell = (c: Conversation, words: string) => {
    if (!c.own && (c.status === 'waiting' || c.status === 'person')) toSlack(c.id, `*${safe(c.visitor)}:* ${safe(words)}`);
  };

  /** What the visitor's chat needs to show who is there. */
  const seen = (c: Conversation) => {
    const ids = [...new Set([...c.messages.map((m) => m.personId), c.personId].filter((x): x is string => !!x))];
    const here = c.status === 'person' ? person(c.personId) : undefined;
    return {
      people: ids.map(person).filter((p): p is Person => !!p).map(face),
      person: here ? here.id : null,
      ticket: c.ticket ? { number: c.ticket.number, about: c.ticket.about } : null,
      writing: c.status === 'person' && (writing.get(c.id) ?? 0) > Date.parse(now()),
    };
  };

  return { owner, person, nameOwner, saveMe, team, arrived, hear, connectSlack, waits, handOver, ask, fill, ticketOf, writes, join, answer, solve, back, tell, seen };
};
