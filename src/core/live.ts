// When a person takes over: tickets, the people of the team, and replies from Slack.

import type { Host } from './api.ts';
import { gist, inWords } from './attach.ts';
import { briefOf } from './brief.ts';
import { behind } from './crew.ts';
import { isEmail, markOf, Refuse, text } from './check.ts';
import { learn } from './learning.ts';
import { lines } from './lines.ts';
import { has } from './own.ts';
import { newId } from './store.ts';
import { clip } from './text.ts';
import { createMail } from './mail.ts';
import type { Attached, Conversation, Jot, Message, Person, Settings, Team, Ticket } from './types.ts';

/** What a visitor may know about someone from the team. */
export interface FaceOf { id: string; name: string; color: string; /** Their job, when they gave one. */ position?: string; /** Changes when the picture does. Empty when there is none. */ photo: string }

/** Someone wrote in a ticket's thread in Slack. */
export interface SlackWords { channel: string; thread: string; user: string; text: string; ts: string }

export const OWNER = 'per_owner';
const COLORS = ['#3fb6c9', '#ff8a5c', '#c6de41', '#b79cf0', '#f2b63c', '#6fd3a2'];
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
const WRITING = 6000;

export const cleanPhoto = (v: unknown, most = 120_000) => {
  const photo = text(v, most, 'Picture');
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
  const face = (p: Person): FaceOf => ({ id: p.id, name: p.name, color: p.color, photo: p.photo && markOf(p.photo), ...(p.position && { position: p.position }) });
  /** The owner's name comes from their account, until they choose another for visitors. */
  const nameOwner = (name: string, email = '') => {
    const known = store.get('people', OWNER);
    if (known ? !email || known.email === email : !name.trim() && !email) return;
    store.put('people', { ...owner(), ...(!known && name.trim() && { name: name.trim().slice(0, 40) }), ...(email && { email }) });
  };
  const nextColor = () => {
    const used = [...store.list('people'), ...store.list('teams')].map((p) => p.color);
    return COLORS.find((c) => !used.includes(c) && c !== COLORS[0]) ?? COLORS[used.length % COLORS.length];
  };

  const mail = createMail({ host, now, settings, owner });

  // ------------------------------------------------------------- teams

  const teamOf = (c: Conversation): Team | undefined => {
    const id = c.teamId ?? (store.get('bots', c.botId)?.teamId || store.get('groups', c.door)?.teamId || behind(store, c.door).bots[0]?.teamId);
    return id ? store.get('teams', id) : undefined;
  };
  /** Whose tickets someone sees. Someone in no team helps everywhere. */
  const sees = (me: Person) => {
    if (me.role === 'owner') return () => true;
    const all = store.list('teams');
    const mine = new Set(all.filter((t) => t.memberIds.includes(me.id)).map((t) => t.id));
    const known = new Set(all.map((t) => t.id));
    return (c: Conversation) => {
      if (!mine.size || c.personId === me.id || c.jots?.some((j) => j.for?.includes(me.id))) return true;
      const id = teamOf(c)?.id;
      return !id || !known.has(id) || mine.has(id);
    };
  };
  const readTeam = async (body: Record<string, any>, old?: Team): Promise<Team> => {
    const known = [OWNER, ...store.list('people').map((p) => p.id)];
    const next: Team = {
      id: old?.id ?? newId('team'),
      name: text(body.name, 40, 'Name', true),
      color: /^#[0-9a-f]{6}$/i.test(body.color) ? body.color : (old?.color ?? nextColor()),
      memberIds: [...new Set((Array.isArray(body.memberIds) ? body.memberIds : []).map(String))].filter((id) => known.includes(id)),
      ...(old?.slack && { slack: old.slack }),
      createdAt: old?.createdAt ?? now(),
      updatedAt: now(),
    };
    const channel = text(body.channel ?? old?.slack?.name, 100, 'Channel').replace(/^#/, '');
    if (!channel) delete next.slack;
    else if (channel !== old?.slack?.name) {
      if (!host.slack || !settings().slack) throw new Refuse(400, 'Connect Slack first.');
      try {
        next.slack = await host.slack.join(channel, `Tickets for ${safe(next.name)} show up here now. Answer them in their threads.`);
      } catch (e) {
        throw new Refuse(502, (e as Error).message);
      }
    }
    return next;
  };
  const teams = async (method: string, id: string | undefined, body: Record<string, any>) => {
    if (method === 'POST' && !id) {
      if (store.list('teams').length >= 30) throw new Refuse(400, 'Thirty teams is the most.');
      return store.put('teams', await readTeam(body));
    }
    const old = id ? store.get('teams', id) : undefined;
    if (!old) throw new Refuse(404, 'That team is not here any more.');
    if (method === 'PUT') return store.put('teams', await readTeam({ ...old, ...body }, old));
    if (method === 'DELETE') {
      store.remove('teams', old.id);
      for (const t of ['bots', 'groups'] as const)
        for (const b of store.list(t)) if (b.teamId === old.id) store.put(t, { ...b, teamId: '' } as never);
      return {};
    }
    throw new Refuse(405, 'Not possible.');
  };

  const saveMe = (me: Person, body: Record<string, any>) =>
    store.put('people', {
      ...me,
      name: text(body.name ?? me.name, 40, 'Name', true),
      position: text(body.position ?? me.position, 60, 'Position'),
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
  /** The link goes to their email when a mail service is connected. link holds {code} where the code belongs. */
  const invited = async (p: Person, link: unknown, again = false) => {
    const code = invite(p) ?? '';
    const at = String(link ?? '').slice(0, 400);
    return { code, mailed: !!code && at.includes('{code}') && (await mail.invite(p, at.replace('{code}', code), again)) };
  };
  const team = async (method: string, id: string | undefined, verb: string | undefined, body: Record<string, any>) => {
    if (method === 'POST' && !id) {
      const name = text(body.name, 40, 'Name', true);
      const email = text(body.email, 200, 'Email', true);
      if (!isEmail(email)) throw new Refuse(400, 'That email does not look right.');
      const all = store.list('people');
      if (all.some((p) => p.email?.toLowerCase() === email.toLowerCase())) throw new Refuse(409, 'Someone on your team has that email already.');
      if (all.length >= 50) throw new Refuse(400, 'Fifty people is the most.');
      const position = text(body.position, 60, 'Position');
      const p: Person = { id: newId('per'), name, email, ...(position && { position }), role: 'agent', color: nextColor(), photo: '', ...(host.team && { invited: true }), createdAt: now(), updatedAt: now() };
      const sent = await invited(p, body.link);
      store.put('people', p);
      return { person: p, ...sent };
    }
    const p = id === OWNER ? owner() : id ? store.get('people', id) : undefined;
    if (p && method === 'PUT') {
      if (body.slack === undefined) return store.put('people', { ...p, name: text(body.name ?? p.name, 40, 'Name', true), position: text(body.position ?? p.position, 60, 'Position'), updatedAt: now() });
      // One account in Slack is one person here.
      const slack = text(body.slack, 40, 'Slack account');
      if (slack) for (const other of store.list('people')) if (other.slack === slack && other.id !== p.id) other.role === 'slack' ? store.remove('people', other.id) : store.put('people', { ...other, slack: '' });
      return store.put('people', { ...p, slack, updatedAt: now() });
    }
    if (!p || p.role === 'owner') throw new Refuse(404, 'That person is not here any more.');
    if (method === 'POST' && verb === 'link' && p.role === 'agent') return { person: p, ...(await invited(p, body.link, !p.invited)) };
    if (method === 'DELETE') {
      host.team?.remove(p.id);
      store.remove('people', p.id);
      for (const t of store.list('teams')) if (t.memberIds.includes(p.id)) store.put('teams', { ...t, memberIds: t.memberIds.filter((m) => m !== p.id) });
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
  /** The channel a ticket belongs in: its team's own, or the usual one. */
  const channelOf = (c: Conversation) => teamOf(c)?.slack?.channel ?? settings().slack!.channel;
  const toSlack = (id: string, words: string, first = false) => {
    if (!settings().slack || !host.slack) return;
    const { slack } = host;
    const next: Promise<void> = (line.get(id) ?? Promise.resolve())
      .then(async () => {
        const c = store.get('conversations', id);
        if (!c || (!first && !c.slack)) return;
        const channel = channelOf(c);
        const at = c.slack?.channel === channel ? c.slack : undefined;
        if (!at && !first) return;
        const ts = await slack.post(channel, words, at?.ts);
        const fresh = store.get('conversations', id);
        if (!at && fresh) store.put('conversations', { ...fresh, slack: { channel, ts } });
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
  const fromSlack = async (user: string): Promise<Person | null> => {
    const all = [owner(), ...store.list('people').filter((p) => p.id !== OWNER)];
    const known = all.find((p) => p.slack === user);
    if (known) return known;
    const found = await host.slack!.who(user).catch((): Awaited<ReturnType<NonNullable<Host['slack']>['who']>> => ({ name: '', photo: '', email: '' }));
    const position = (found.position ?? '').trim().slice(0, 60);
    const name = found.name.trim().slice(0, 40) || 'The team';
    // The same colleague may have a login here too.
    const free = all.filter((p) => !p.slack);
    const same = free.find((p) => found.email && p.email?.toLowerCase() === found.email.toLowerCase()) ?? free.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (!same && settings().slack?.only) return null;
    if (same) return store.put('people', { ...same, slack: user, photo: same.photo || found.photo, position: same.position || position, updatedAt: now() });
    return store.put('people', { id: newId('per'), name, position, role: 'slack', slack: user, color: nextColor(), photo: found.photo, createdAt: now(), updatedAt: now() });
  };

  // Slack sends a message again when an answer takes too long.
  const heard = new Set<string>();
  const hear = async (m: SlackWords) => {
    const key = `${m.channel}/${m.ts}`;
    const s = settings().slack;
    if (heard.has(key) || !s || (m.channel !== s.channel && !store.list('teams').some((t) => t.slack?.channel === m.channel))) return;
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
    if (!who) return toSlack(id, `<@${m.user.replace(/\W/g, '')}>, the visitor did not get this. Only people on the team can answer from here. The owner can add you in Supportium, under Settings, People.`);
    if (command === 'bot') back(c);
    else if (command) solve(c);
    else answer(c, who, clip(words, 4000), true);
  };

  const connectSlack = async (method: string, verb: string | undefined, body: Record<string, any>) => {
    const { slack: _, ...s } = settings();
    if (method === 'GET' && verb === 'people') {
      if (!host.slack || !_) throw new Refuse(400, 'Connect Slack first.');
      try {
        return { people: await host.slack.people() };
      } catch (e) {
        throw new Refuse(502, (e as Error).message);
      }
    }
    if (method === 'PUT' && verb === 'only') {
      if (!_) throw new Refuse(400, 'Connect Slack first.');
      return store.put('settings', { ...s, slack: { ..._, only: body.only === true } });
    }
    if (method === 'DELETE') {
      host.slack?.forget();
      store.put('settings', s);
      for (const t of store.list('teams')) if (t.slack) store.put('teams', { ...t, slack: undefined });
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
      await match().catch((e) => host.log?.(`Slack did not list its people: ${(e as Error).message}`));
      return slack;
    } catch (e) {
      throw new Refuse(502, (e as Error).message);
    }
  };

  /** Finds everyone's Slack account by their email. */
  const match = async () => {
    const there = await host.slack!.people();
    const all = store.list('people');
    const taken = new Set(all.map((p) => p.slack));
    for (const p of all) {
      const same = !p.slack && p.email && there.find((x) => x.email.toLowerCase() === p.email!.toLowerCase() && !taken.has(x.id));
      if (same) store.put('people', { ...p, slack: same.id, updatedAt: now() });
    }
  };

  // ------------------------------------------------------------- tickets

  const ticketOf = (c: Conversation, t: Partial<Ticket> = {}) => {
    if (!c.ticket) {
      const s = settings();
      const number = (s.tickets ?? 0) + 1;
      store.put('settings', { ...s, tickets: number });
      const last = c.messages.findLast((m) => m.from === 'visitor');
      const asked = last ? gist(last).replace(/\*\*/g, '') : '';
      c.ticket = { number, about: clip(asked, 300), name: '', email: '', at: now() };
    }
    for (const k of ['about', 'name', 'email'] as const) if (t[k]) c.ticket[k] = t[k];
    if (c.ticket.name) c.visitor = c.ticket.name;
    return c.ticket;
  };

  /** Everyone who gets this ticket: its team, or the whole team. */
  const crowd = (c: Conversation) => {
    const ids = teamOf(c)?.memberIds ?? [];
    const all = [owner(), ...store.list('people').filter((p) => p.id !== OWNER)];
    const inTeam = all.filter((p) => ids.includes(p.id));
    return inTeam.length ? inTeam : all;
  };

  /** Someone waits for a person: tell the team once, wherever they asked to be told. */
  const waits = (c: Conversation, details?: Partial<Ticket>) => {
    if (c.own) return;
    const t = ticketOf(c, details);
    if (c.status === 'waiting' || c.status === 'person') return;
    c.status = 'waiting';
    const team = teamOf(c);
    if (team) c.teamId = team.id;
    slackTicket(c, t);
    const s = settings();
    mail.ticket(c, t, crowd(c), [t.email && `Email: ${t.email}`, c.page && `On the page: ${c.page}`].filter((x): x is string => !!x));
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

  // A snoozed ticket is out of everyone's way. The visitor is not told, and can write at any time.
  const asleep = (c: Conversation) => !!c.snooze && !c.snooze.woke && c.status !== 'solved';
  const rouse = (c: Conversation, why: 'reply' | 'time' | 'person') => {
    if (c.snooze && !c.snooze.woke) c.snooze = { ...c.snooze, woke: now(), why };
  };
  const snooze = (c: Conversation, who: Person, day: unknown) => {
    const t = Date.parse(String(day ?? ''));
    const from = Date.parse(now());
    if (!(t > from)) throw new Refuse(400, 'Pick a time that is still to come.');
    if (t > from + 366 * 864e5) throw new Refuse(400, 'A year is the longest.');
    if (c.status !== 'waiting' && c.status !== 'person') throw new Refuse(409, 'Only an open ticket can be snoozed.');
    ticketOf(c);
    c.snooze = { until: new Date(t).toISOString(), by: who.id, at: now() };
    save(c);
    toSlack(c.id, `_${safe(who.name)} snoozed this ticket. It comes back by itself, or when the visitor writes._`);
  };
  const wake = (c: Conversation) => {
    rouse(c, 'person');
    save(c);
  };
  /** The visitor wrote while their ticket was snoozed. Whoever put it aside may be away, so it goes back to the whole team. */
  const stir = (c: Conversation, words: string) => {
    if (!asleep(c)) return;
    const t = ticketOf(c);
    rouse(c, 'reply');
    c.status = 'waiting';
    toSlack(c.id, `*Ticket #${t.number} is back:* ${safe(c.visitor)} wrote while it was snoozed. Anyone can pick it up.`);
    mail.awake(c, crowd(c), `${c.visitor} wrote while it was snoozed, so anyone can pick it up.`, words ? [words] : []);
    const s = settings();
    if (!s.notify?.on || !host.notify) return;
    const link = s.notify.link ? `${s.notify.link}#inbox/${c.id}` : '';
    host.notify({ event: 'waiting', visitor: c.visitor, text: [`Ticket #${t.number} is back: ${c.visitor} wrote while it was snoozed.`, words && clip(words, 300), link].filter(Boolean).join('\n'), ...(link && { link }) }).catch((e) => host.log?.(`The notice did not go out: ${(e as Error).message}`));
  };
  /** The day has come. It stays with whoever had it, and they are told. */
  const rise = (c: Conversation) => {
    rouse(c, 'time');
    const by = person(c.snooze!.by);
    if (c.status === 'person' && !person(c.personId)) c.status = 'waiting';
    save(c);
    toSlack(c.id, `*Ticket #${c.ticket!.number} is back:* it was snoozed until now.`);
    mail.awake(c, by ? [by] : crowd(c), 'It was snoozed until now.', c.ticket!.about ? [c.ticket!.about] : []);
  };
  /** A person was on this ticket before it came back, so a bot does not step in between. */
  const hushed = (c: Conversation) => c.status === 'waiting' && c.snooze?.why === 'reply' && c.messages.some((m) => m.from === 'person');

  /** When a ticket closes by itself. It counts from the last message, whoever wrote it, and from the end of a snooze. */
  const until = (c: Conversation) => {
    const days = settings().ticketDays;
    if (asleep(c) || !days || !c.ticket || (c.status !== 'waiting' && c.status !== 'person')) return '';
    const last = [c.ticket.at, c.messages.findLast((m) => m.from !== 'note')?.at ?? '', c.snooze?.woke ?? ''].sort().at(-1)!;
    return new Date(Date.parse(last) + days * 864e5).toISOString();
  };
  /** Brings back the tickets whose day has come, and closes the ones that ran out. */
  const expire = (only?: string) => {
    const s = settings();
    const at = now();
    const all = only ? [store.get('conversations', only)] : store.list('conversations');
    for (const c of all) if (c && asleep(c) && c.snooze!.until <= at) rise(c);
    if (!s.ticketDays) return 0;
    const due = all.filter((c): c is Conversation => !!c && !!until(c) && until(c) <= at);
    for (const c of due) {
      c.status = 'solved';
      c.expired = at;
      say(c, { from: 'note', text: speak(c).expired(c.ticket!.number, s.ticketDays!) });
      save(c);
      toSlack(c.id, `Ticket #${c.ticket!.number} expired: no message for ${s.ticketDays} ${s.ticketDays === 1 ? 'day' : 'days'}. It opens again when the visitor writes, or when you reply here.`);
    }
    return due.length;
  };
  /** The visitor came back to a ticket that ran out, so the team hears of it again. */
  const reopen = (c: Conversation) => {
    if (!c.expired) return false;
    delete c.expired;
    waits(c);
    say(c, { from: 'note', text: speak(c).reopened(c.ticket!.number) });
    return true;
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
    rouse(c, 'person');
    delete c.expired;
    // A form that nobody needs any more.
    for (const m of c.messages) if (m.ticket === 'asking') m.ticket = 'sent';
    c.status = 'person';
    c.personId = who.id;
    say(c, { from: 'note', personId: who.id, text: speak(c).joined(who.name) });
    return true;
  };
  const answer = (c: Conversation, who: Person, words: string, inSlack = false, files: Attached[] = [], more: Partial<Message> = {}) => {
    join(c, who);
    say(c, { from: 'person', personId: who.id, text: words, ...(files.length && { files }), ...more });
    writing.delete(c.id);
    save(c);
    mail.replied(c.id);
    if (!inSlack) toSlack(c.id, `*${safe(who.name)}:* ${safe([words, inWords(files)].filter(Boolean).join('\n'))}`);
  };
  /** A note for the team: it goes into the ticket's thread in Slack, and to whoever is named in it. */
  const noted = (c: Conversation, who: Person, jot: Jot) => {
    const to = (jot.for ?? []).map(person).filter((p): p is Person => !!p);
    const there = to.flatMap((p) => (p.slack ? `<@${p.slack.replace(/\W/g, '')}>` : [])).join(' ');
    toSlack(c.id, `_Note from ${safe(who.name)}, only for the team:_ ${safe(jot.text)}${there && ` ${there}`}`);
    mail.named(c, who, jot.text, to);
  };
  /** Gives a chat to another team. */
  const move = (c: Conversation, id: string) => {
    const to = store.get('teams', id);
    if (!to) throw new Refuse(404, 'That team is not here any more.');
    if (teamOf(c)?.id === to.id && c.teamId) return;
    const before = c.slack?.channel;
    c.teamId = to.id;
    rouse(c, 'person');
    say(c, { from: 'note', text: speak(c).moved(to.name) });
    // The one who had it lets go, so that the new team sees it waiting.
    if (c.status === 'person' && !to.memberIds.includes(c.personId ?? '')) c.status = 'waiting';
    ticketOf(c);
    save(c);
    const { slack } = settings();
    if (!slack || !host.slack || channelOf(c) === before) return;
    if (before) void host.slack.post(before, `${safe(to.name)} will take it from here.`, c.slack!.ts).catch(() => {});
    slackTicket(c, c.ticket!);
  };
  const solve = (c: Conversation) => {
    // What a person solved is worth keeping too, unless an article already covers it.
    const replies = c.messages.filter((m) => m.from === 'person');
    const first = c.messages.findIndex((m) => m.from === 'person');
    const asked = c.messages.slice(0, first).filter((m) => m.from === 'visitor');
    const kept = replies.map((m) => m.text).filter(Boolean).join('\n\n');
    if (kept && asked.length && c.status !== 'solved') {
      const linked = c.messages.map((m) => m.suggestionId).findLast(Boolean);
      const known = linked ? store.get('suggestions', linked) : undefined;
      learn(store, now(), {
        kind: 'answer',
        question: known?.question ?? gist(asked.at(-1)!).replace(/\*\*/g, ''),
        title: known?.title,
        body: kept,
        basis: 'person',
        botId: c.botId,
        conversationId: c.id,
      });
    }
    if (c.status !== 'solved') toSlack(c.id, 'Marked as solved.');
    rouse(c, 'person');
    c.status = 'solved';
    save(c);
  };
  const back = (c: Conversation) => {
    const bot = store.get('bots', c.botId)?.name ?? 'The bot';
    rouse(c, 'person');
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
      ticket: c.ticket ? { number: c.ticket.number, about: c.ticket.about, until: until(c) } : null,
      writing: c.status === 'person' && (writing.get(c.id) ?? 0) > Date.parse(now()),
    };
  };

  return { mail, asleep, snooze, wake, stir, hushed, until, expire, reopen, sees, teams, teamOf, move, owner, person, nameOwner, saveMe, team, arrived, hear, connectSlack, waits, handOver, ask, fill, ticketOf, writes, join, answer, noted, solve, back, tell, seen };
};
