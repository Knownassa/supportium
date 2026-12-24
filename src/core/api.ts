// Every request the widget and the dashboard make lands here. It knows nothing
// about HTTP servers or databases, so the same code runs in Node and in a browser tab.

import { groupBots, runAgent, team, type Outcome, type TurnInput } from './agent.ts';
import { briefOf } from './brief.ts';
import { runBuiltin } from './builtin.ts';
import { addToKnowledge, closeTaught, confirmLearned, keepAsSkill, learn, needsLearning } from './learning.ts';
import { lines } from './lines.ts';
import { ModelError, STOP, type Model } from './model.ts';
import { has, isOwn, OWN } from './own.ts';
import { parseSkill, printSkill } from './skillfile.ts';
import { newId, newToken, type Store } from './store.ts';
import { clip } from './text.ts';
import { PROBLEMS, type Article, type Basis, type Bot, type Conversation, type Group, type Message, type PageMap, type Pin, type Settings, type Skill, type Suggestion, type WalkStep } from './types.ts';

export interface Host {
  store: Store;
  /** The model for these settings, or null when none is connected. */
  model(settings: Settings): Model | null;
  /** Reads a web page for import. */
  readPage?(url: string): Promise<{ title: string; body: string }>;
  /** Calls the address behind a skill. */
  callAction?(skill: Skill, input: Record<string, string>): Promise<string>;
  /** Saves the provider key somewhere the API never reads back. */
  saveKey?(key: string): void;
  /** Keeps the address for notices somewhere the API never reads back. Empty removes it. */
  saveNotify?(address: string): void;
  /** Sends a notice to that address. */
  notify?(notice: Notice): Promise<void>;
  listModels?(settings: Settings): Promise<string[]>;
  now?(): string;
  log?(message: string): void;
}

/** Something the owner should hear about while the dashboard is closed. */
export interface Notice {
  text: string;
  event: 'waiting' | 'test';
  visitor?: string;
  link?: string;
}

export interface Request {
  method: string;
  path: string;
  body?: unknown;
  /** True once the server has checked the owner's session. */
  owner: boolean;
  /** The visitor's conversation token. */
  token?: string;
}
export interface Response {
  status: number;
  body: unknown;
}

class Refuse extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  company: '',
  about: '',
  origins: [],
  theme: 'auto',
  provider: { kind: 'none', baseUrl: '', model: '', hasKey: false },
  dailyLimit: 300,
  own: {},
  notify: { on: false, link: '' },
  keepDays: 0,
};

const text = (v: unknown, max: number, name: string, required = false) => {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') throw new Refuse(400, `${name} should be text.`);
  const s = v.trim();
  if (required && !s) throw new Refuse(400, `${name} is empty.`);
  if (s.length > max) throw new Refuse(400, `${name} is too long. The most is ${max} characters.`);
  return s;
};
const list = <T>(v: unknown, max: number, each: (x: any) => T): T[] => (Array.isArray(v) ? v.slice(0, max).map(each) : []);
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});

const short = (x: unknown, n: number) => clip(String(x ?? '').replace(/\s+/g, ' ').trim(), n);
const cleanPin = (v: unknown): Pin | undefined => {
  const p = obj(v);
  const pin = { label: short(p.label, 80), role: short(p.role, 20) };
  return pin.label ? { ...pin, ...(p.says && { says: short(p.says, 240) }) } : undefined;
};

const cleanPage = (v: unknown): PageMap | null => {
  const p = obj(v);
  if (!Array.isArray(p.items)) return null;
  return {
    title: short(p.title, 120),
    path: short(p.path, 200),
    headings: list(p.headings, 12, (h) => short(h, 80)).filter(Boolean),
    items: list(p.items, 90, (x) => {
      const i = obj(x);
      return {
        ref: short(i.ref, 8),
        role: short(i.role, 20),
        label: short(i.label, 80),
        ...(PROBLEMS.includes(i.problem) && { problem: i.problem }),
        ...(i.says && { says: short(i.says, 240) }),
        ...(i.menu === true && { menu: true }),
      };
    }).filter((i) => i.ref && i.label),
  };
};

export const createApp = (host: Host) => {
  const { store } = host;
  const now = () => host.now?.() ?? new Date().toISOString();
  const settings = (): Settings => {
    const saved = store.get('settings', 'settings');
    return { ...DEFAULT_SETTINGS, ...saved, provider: { ...DEFAULT_SETTINGS.provider, ...saved?.provider } };
  };

  // How many AI replies went out today. Counted from storage once, then kept here.
  let spent = { day: '', count: 0 };
  const today = () => {
    const day = now().slice(0, 10);
    if (spent.day !== day) {
      const count = store
        .list('conversations')
        .filter((c) => c.updatedAt.startsWith(day))
        .reduce((n, c) => n + c.messages.filter((m) => m.ai && m.at.startsWith(day)).length, 0);
      spent = { day, count };
    }
    return spent;
  };

  const door = (id: string): { bot: Bot; group?: Group } => {
    const group = store.get('groups', id);
    const bot = group ? groupBots(store, group)[0] : store.get('bots', id);
    if (!bot) throw new Refuse(404, 'This bot does not exist any more.');
    return { bot, group };
  };

  /** What a visitor may know about the bots. Never their instructions. */
  const face = (b: Bot) => ({ id: b.id, name: b.name, role: b.role, color: b.color });
  const publicDoor = (id: string) => {
    const { bot, group } = door(id);
    const s = settings();
    return {
      id,
      name: group?.name ?? bot.name,
      company: s.company,
      theme: s.theme,
      welcome: bot.welcome,
      quickReplies: bot.quickReplies,
      guide: (group ? groupBots(store, group) : [bot]).some((b) => b.guide),
      explain: has(s, 'explain'),
      stuck: has(s, 'stuck') && bot.guide,
      lead: bot.id,
      bots: (group ? groupBots(store, group) : [bot]).map(face),
    };
  };
  const publicConversation = (c: Conversation) => ({
    id: c.id,
    status: c.status,
    botId: c.botId,
    messages: c.messages.map(({ suggestionId: _s, basis, ai: _a, ...m }) => ({ ...m, unsure: basis === 'none' })),
  });

  const say = (c: Conversation, m: Omit<Message, 'id' | 'at'>): Message => {
    const message = { id: newId('msg'), at: now(), ...m };
    c.messages.push(message);
    return message;
  };
  /** The visitor's own language, from what they wrote. */
  const speak = (c: Conversation) => lines(c.messages.filter((m) => m.from === 'visitor').map((m) => m.text).join(' '));
  const save = (c: Conversation) => store.put('conversations', { ...c, updatedAt: now() });

  const act = async (skill: Skill, input: Record<string, string>) => {
    if (!host.callAction) return 'This skill cannot reach its address from here.';
    try {
      return await host.callAction(skill, input);
    } catch (e) {
      host.log?.(`Skill "${skill.name}" failed: ${(e as Error).message}`);
      return 'The other system did not answer. Tell the visitor it did not go through.';
    }
  };

  /** Paths being recorded right now: a code, and the skill it belongs to. */
  const recording = new Map<string, { skillId: string; until: number }>();
  const recorder = (code: string) => {
    const r = recording.get(code);
    const skill = r && r.until > Date.parse(now()) ? store.get('skills', r.skillId) : undefined;
    if (!skill) throw new Refuse(410, 'This recording has ended. Start a new one from the skill.');
    return skill;
  };
  const readSteps = (v: unknown): WalkStep[] =>
    list(v, 12, (w) => ({ target: text(obj(w).target, 200, 'What to point at'), say: text(obj(w).say, 240, 'Comment') })).filter((w) => w.target && w.say);

  /** Someone waits for a person: tell the owner once, wherever they asked to be told. */
  const waits = (c: Conversation) => {
    if (c.own || c.status === 'waiting') return;
    c.status = 'waiting';
    const s = settings();
    if (!s.notify?.on || !host.notify) return;
    const b = has(s, 'brief') ? briefOf(store, c) : null;
    const link = s.notify.link ? `${s.notify.link}#inbox/${c.id}` : '';
    const lines = [
      `${c.visitor} is waiting for a person${s.company ? ` at ${s.company}` : ''}.`,
      b && `They asked: ${b.asked}`,
      b?.page && `On the page: ${b.page}`,
      link,
    ];
    host.notify({ event: 'waiting', visitor: c.visitor, text: lines.filter(Boolean).join('\n'), ...(link && { link }) }).catch((e) => host.log?.(`The notice did not go out: ${(e as Error).message}`));
  };

  const settle = (c: Conversation, o: Outcome, asked: string, ai: boolean) => {
    for (const note of o.notes) say(c, { from: 'note', text: note });
    c.botId = o.botId;
    const sources = o.sourceIds
      .map((id) => store.get('articles', id))
      .filter((a): a is Article => !!a)
      .map((a) => {
        if (!c.own) store.put('articles', { ...a, used: a.used + 1 });
        return { id: a.id, title: a.title, url: a.url };
      });
    const form = o.formSkillId ? store.get('skills', o.formSkillId) : undefined;
    const confirm = o.confirm ? store.get('skills', o.confirm.skillId) : undefined;
    const message = say(c, {
      from: 'bot',
      botId: o.botId,
      text: o.text,
      basis: o.basis,
      ...(ai && { ai }),
      ...(sources.length && { sources }),
      ...(o.guide && { guide: { ...o.guide, state: 'offered' as const } }),
      ...(form && { form: { skillId: form.id, name: form.name, fields: form.form, sent: false } }),
      ...(confirm && { confirm: { skillId: confirm.id, name: confirm.name, input: o.confirm!.input, state: 'asking' as const } }),
    });
    if (needsLearning(o.basis) && o.draft && !c.own) {
      const s = learn(store, now(), {
        kind: o.basis === 'none' ? 'gap' : 'answer',
        ...o.draft,
        question: o.draft.question || asked,
        basis: o.basis,
        botId: o.botId,
        conversationId: c.id,
        // Only a way the bot found by itself. A skill's own walkthrough is known already.
        ...(o.guide && !o.guide.skillId && has(settings(), 'keep') && { steps: o.guide.steps }),
      });
      message.suggestionId = s.id;
    }
    if (o.brief) c.brief = o.brief;
    if (o.wantsPerson) waits(c);
  };

  const turn = async (c: Conversation, asked: string, page: PageMap | null, pin?: Message['pin']) => {
    const s = settings();
    const input: TurnInput = { store, settings: s, conversation: c, text: asked, page, pin, runAction: act };
    const model = host.model(s);
    if (model && today().count < s.dailyLimit) {
      try {
        const o = await runAgent(model, input);
        today().count++;
        return { o, ai: true };
      } catch (e) {
        // The visitor still gets the best answer the knowledge base has.
        host.log?.(`AI model failed, answered without it: ${(e as Error).message}`);
      }
    }
    return { o: runBuiltin(input), ai: false };
  };

  const mine = (id: string, token?: string) => {
    const c = store.get('conversations', id);
    if (!c || !token || c.token !== token) throw new Refuse(404, 'This conversation is not here.');
    return c;
  };

  // One turn at a time per conversation, so two quick messages cannot overwrite each other.
  const busy = new Set<string>();

  const visitor = async (method: string, path: string[], body: Record<string, any>, token?: string) => {
    if (path[0] === 'door' && method === 'GET') return publicDoor(path[1]);
    if (path[0] === 'record' && path[1]) {
      const skill = recorder(path[1]);
      if (method === 'GET') return { name: skill.name };
      const steps = readSteps(body.walkthrough);
      if (!steps.length) throw new Refuse(400, 'Press at least one thing first.');
      recording.delete(path[1]);
      store.put('skills', { ...skill, walkthrough: steps, lost: [], updatedAt: now() });
      return { saved: steps.length };
    }
    if (path[0] !== 'chat') throw new Refuse(404, 'Nothing here.');
    if (path.length === 1 && method === 'POST') {
      const { bot } = door(text(body.door, 60, 'door', true));
      const c: Conversation = {
        id: newId('con'),
        door: body.door,
        botId: bot.id,
        token: newToken(),
        visitor: `Visitor ${newId('v').slice(2, 6).toUpperCase()}`,
        status: 'bot',
        page: clip(String(body.page ?? ''), 200),
        messages: [],
        createdAt: now(),
        updatedAt: now(),
      };
      store.put('conversations', c);
      return { token: c.token, conversation: publicConversation(c) };
    }
    const c = mine(path[1], token);
    if (path.length === 2 && method === 'GET') return publicConversation(c);
    if (method !== 'POST') throw new Refuse(405, 'Not possible.');
    if (busy.has(c.id)) throw new Refuse(409, 'Still answering your last message.');
    busy.add(c.id);
    try {
      await step(c, path[2], body);
      return publicConversation(store.get('conversations', c.id) ?? c);
    } finally {
      busy.delete(c.id);
    }
  };

  /** Saves a finished turn without losing what a person wrote in the meantime. */
  const finish = (c: Conversation, began: number, work: (fresh: Conversation) => void) => {
    const fresh = store.get('conversations', c.id);
    if (!fresh) return;
    // A person stepped in while the model was thinking: their word stands.
    if (fresh.status === 'person' && fresh.messages.length > began) return;
    work(fresh);
    save(fresh);
  };

  const step = async (c: Conversation, what: string, body: Record<string, any>) => {
    if (what === 'message') {
      if (c.messages.length > 400) throw new Refuse(429, 'This chat is very long. Please start a new one.');
      const said = text(body.text, 2000, 'Your message', true);
      const page = cleanPage(body.page);
      const pin = cleanPin(body.pin);
      const before = structuredClone(c);
      say(c, { from: 'visitor', text: said, ...(pin && { pin }) });
      if (page?.path) c.page = page.path;
      if (c.status === 'solved') c.status = 'bot';
      save(c);
      // While a person is in charge the bot stays quiet.
      if (c.status === 'person') return;
      const began = c.messages.length;
      const { o, ai } = await turn(before, said, page, pin);
      finish(c, began, (fresh) => settle(fresh, o, said, ai));
      return;
    }
    if (what === 'guided') {
      const m = c.messages.find((x) => x.id === body.messageId);
      if (!m?.guide) throw new Refuse(404, 'That guide is not here.');
      m.guide.state = 'done';
      save(c);
      if (!body.finished || !m.ai || c.status === 'person') return;
      // The page may have changed after the last press, so let the bot look again.
      const page = cleanPage(body.page);
      const began = c.messages.length;
      const { o, ai } = await turn(
        c,
        `[The visitor followed every step you pointed at for "${m.guide.goal}". Look at the page as it is now. If something is left to do, guide them to it. If not, answer with one short sentence, based_on chat.]`,
        page,
      );
      if (ai) finish(c, began, (fresh) => settle(fresh, { ...o, draft: undefined }, m.guide!.goal, ai));
      return;
    }
    if (what === 'lost') {
      const m = c.messages.find((x) => x.id === body.messageId);
      const step = m?.guide?.steps[Number(body.index)];
      const skill = m?.guide?.skillId ? store.get('skills', m.guide.skillId) : undefined;
      if (c.own || !step || !skill?.walkthrough.some((w) => w.target === step.target) || !has(settings(), 'mend')) return;
      const lost = skill.lost ?? [];
      const known = lost.find((l) => l.target === step.target);
      const page = clip(String(body.page ?? ''), 200);
      if (known) Object.assign(known, { times: known.times + 1, page, at: now() });
      else lost.push({ target: step.target, times: 1, page, at: now() });
      // updatedAt stays, because the owner has not changed anything.
      store.put('skills', { ...skill, lost });
      return;
    }
    if (what === 'helped') {
      const m = c.messages.find((x) => x.id === body.messageId && x.from === 'bot');
      if (!m) throw new Refuse(404, 'That message is not here.');
      const helped = body.helped === true;
      if (m.helped !== undefined) return;
      m.helped = helped;
      if (m.suggestionId) confirmLearned(store, m.suggestionId, helped, now());
      if (helped) c.status = 'solved';
      save(c);
      return;
    }
    if (what === 'person') {
      if (c.status === 'person' || c.status === 'waiting') return;
      waits(c);
      say(c, { from: 'note', text: speak(c).willReply });
      save(c);
      return;
    }
    if (what === 'form') {
      const m = c.messages.find((x) => x.id === body.messageId);
      if (!m?.form || m.form.sent) throw new Refuse(404, 'That form is not here.');
      const values = obj(body.values);
      const lines = m.form.fields.map((f) => {
        const v = text(values[f.name], f.type === 'long' ? 2000 : 300, f.label, f.required);
        if (v && f.type === 'email' && !/^\S+@\S+\.\S+$/.test(v)) throw new Refuse(400, `${f.label} does not look right.`);
        return v ? `**${f.label}${/[:?？]\s*$/.test(f.label) ? '' : ':'}** ${v}` : '';
      });
      m.form.sent = true;
      say(c, { from: 'visitor', text: `**${m.form.name}**\n${lines.filter(Boolean).join('\n')}` });
      say(c, { from: 'note', text: speak(c).sent });
      if (c.status !== 'person') waits(c);
      save(c);
      return;
    }
    if (what === 'confirm') {
      const m = c.messages.find((x) => x.id === body.messageId);
      if (!m?.confirm || m.confirm.state !== 'asking') throw new Refuse(404, 'That question is not here.');
      const yes = body.yes === true;
      m.confirm.state = yes ? 'yes' : 'no';
      save(c);
      if (!yes) return;
      const skill = store.get('skills', m.confirm.skillId);
      if (!skill?.action || !skill.on) throw new Refuse(410, 'This is no longer available.');
      const result = await act(skill, m.confirm.input);
      const began = c.messages.length;
      const { o, ai } = await turn(c, `[The visitor approved "${skill.name}". It ran and returned: ${clip(result, 1500)}. Tell them the result in one or two sentences, based_on skill.]`, null);
      finish(c, began, (fresh) =>
        ai ? settle(fresh, { ...o, draft: undefined }, skill.name, ai) : void say(fresh, { from: 'bot', botId: c.botId, basis: 'skill', text: clip(result, 600) }),
      );
      return;
    }
    throw new Refuse(404, 'Nothing here.');
  };

  // ---------------------------------------------------------------- owner

  const readBot = (b: Record<string, any>, old?: Bot): Bot => ({
    id: old?.id ?? newId('bot'),
    name: text(b.name, 40, 'Name', true),
    role: text(b.role, 200, 'What this bot is for', true),
    instructions: text(b.instructions, 6000, 'How it works'),
    color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#c6de41',
    welcome: text(b.welcome, 400, 'Welcome message'),
    quickReplies: list(b.quickReplies, 6, (q) => text(q, 80, 'Quick reply')).filter(Boolean),
    beyond: b.beyond === 'never' ? 'never' : 'careful',
    guide: b.guide !== false,
    skillIds: list(b.skillIds, 200, String).filter((id) => store.get('skills', id)),
    createdAt: old?.createdAt ?? now(),
    updatedAt: now(),
  });
  const readGroup = (g: Record<string, any>, old?: Group): Group => {
    const members = [...new Set(list(g.memberIds, 12, String))].filter((id) => store.get('bots', id));
    if (members.length < 2) throw new Refuse(400, 'A group needs at least two bots.');
    return {
      id: old?.id ?? newId('grp'),
      name: text(g.name, 40, 'Name', true),
      leadId: members.includes(g.leadId) ? g.leadId : members[0],
      memberIds: members,
      createdAt: old?.createdAt ?? now(),
      updatedAt: now(),
    };
  };
  const readSkill = (s: Record<string, any>, old?: Skill): Skill => {
    const a = s.action ? obj(s.action) : null;
    let action: Skill['action'] = null;
    if (a && text(a.url, 500, 'Address')) {
      const url = text(a.url, 500, 'Address');
      if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Refuse(400, 'The address should start with https://');
      action = {
        method: a.method === 'POST' ? 'POST' : 'GET',
        url,
        params: list(a.params, 12, (p) => ({
          name: text(obj(p).name, 40, 'Detail name').replace(/[^\w]/g, '_'),
          about: text(obj(p).about, 200, 'About this detail'),
        })).filter((p) => p.name),
        confirm: a.confirm !== false,
      };
    }
    const walkthrough = readSteps(s.walkthrough);
    return {
      id: old?.id ?? newId('skl'),
      name: text(s.name, 60, 'Name', true),
      when: text(s.when, 300, 'When to use it', true),
      steps: text(s.steps, 8000, 'Steps'),
      walkthrough,
      // A stop the owner took out or renamed is not lost any more.
      ...(old?.lost && { lost: old.lost.filter((l) => walkthrough.some((w) => w.target === l.target)) }),
      form: list(s.form, 12, (f) => {
        const label = text(obj(f).label, 80, 'Question');
        return {
          label,
          name: text(obj(f).name, 40, 'Name') || label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_') || 'field',
          type: ['email', 'number', 'long'].includes(obj(f).type) ? obj(f).type : 'text',
          required: obj(f).required !== false,
        };
      }).filter((f) => f.label),
      action,
      on: s.on !== false,
      createdAt: old?.createdAt ?? now(),
      updatedAt: now(),
    };
  };
  const readArticle = (a: Record<string, any>, old?: Article): Article => {
    const url = text(a.url ?? old?.url, 500, 'Link');
    if (url && !/^https?:\/\//.test(url)) throw new Refuse(400, 'The link should start with https://');
    return {
      id: old?.id ?? newId('art'),
      title: text(a.title, 160, 'Title', true),
      body: text(a.body, 60000, 'Article', true),
      url,
      source: old?.source ?? (a.source === 'imported' ? 'imported' : 'written'),
      live: a.live !== false,
      used: old?.used ?? 0,
      createdAt: old?.createdAt ?? now(),
      updatedAt: now(),
    };
  };

  const report = () => {
    const since = new Date(Date.parse(now()) - 30 * 864e5).toISOString();
    const recent = store.list('conversations').filter((c) => c.updatedAt >= since && c.messages.length && !c.own);
    const by: Record<Basis | 'person', number> = { knowledge: 0, skill: 0, page: 0, general: 0, none: 0, chat: 0, person: 0 };
    for (const c of recent)
      for (const m of c.messages) {
        if (m.at < since) continue;
        if (m.from === 'person') by.person++;
        else if (m.from === 'bot' && m.basis) by[m.basis]++;
      }
    return { chats: recent.length, solved: recent.filter((c) => c.status === 'solved').length, by };
  };

  const row = (c: Conversation) => {
    const last = c.messages.findLast((m) => m.from !== 'note' && m.text);
    return {
      id: c.id,
      visitor: c.visitor,
      status: c.status,
      botId: c.botId,
      door: c.door,
      page: c.page,
      updatedAt: c.updatedAt,
      last: last ? clip(last.text.replace(/\*\*/g, ''), 90) : '',
      lastFrom: last?.from ?? 'visitor',
    };
  };

  /** The owner talking to a bot or group: ask it what a visitor would, or teach it something. */
  const desk = async (method: string, id: string, verb: string | undefined, body: Record<string, any>) => {
    const { bot } = door(id);
    const key = `own_${id}`;
    const c: Conversation = store.get('conversations', key) ?? {
      id: key, door: id, botId: bot.id, token: newToken(), visitor: 'You', status: 'bot', page: '', messages: [], own: true, createdAt: now(), updatedAt: now(),
    };
    if (method === 'DELETE') {
      store.remove('conversations', key);
      return { messages: [] };
    }
    if (method === 'POST') {
      if (busy.has(key)) throw new Refuse(409, 'Still answering your last message.');
      busy.add(key);
      try {
        // Only the latest part is kept: this is a place to try things, not a record.
        c.messages = c.messages.slice(-60);
        if (verb === 'ask') {
          const said = text(body.text, 2000, 'Your message', true);
          const before = structuredClone(c);
          say(c, { from: 'visitor', text: said });
          const { o, ai } = await turn(before, said, null);
          settle(c, o, said, ai);
        } else if (verb === 'teach') {
          const said = text(body.text, 60000, 'What it should know', true);
          const question = text(body.question, 160, 'The question');
          const title = question || clip(said.split(/(?<=[.!?।])\s|\n/)[0].replace(/[.।]$/, ''), 120);
          const article = store.put('articles', readArticle({ title, body: said, url: '', source: 'written', live: true }));
          closeTaught(store, article, now());
          say(c, { from: 'person', text: said });
          say(c, { from: 'bot', botId: c.botId, basis: 'chat', text: 'Got it. Every bot answers with this from now on.', sources: [{ id: article.id, title: article.title, url: '' }] });
        } else throw new Refuse(404, 'Nothing here.');
        save(c);
      } finally {
        busy.delete(key);
      }
    }
    return { messages: c.messages.map(({ ai: _a, ...m }) => m) };
  };

  const owner = async (method: string, path: string[], body: Record<string, any>): Promise<unknown> => {
    const [table, id, verb] = path;
    if (table === 'state' && method === 'GET') {
      return {
        settings: settings(),
        bots: store.list('bots'),
        groups: store.list('groups'),
        skills: store.list('skills'),
        articles: store.list('articles'),
        suggestions: store.list('suggestions').filter((s) => s.status === 'open'),
        conversations: store
          .list('conversations')
          .filter((c) => c.messages.length && !c.own)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .slice(0, 200)
          .map(row),
        own: OWN.map((o) => ({ key: o.key, on: has(settings(), o.key) })),
        report: report(),
        aiToday: today().count,
      };
    }
    if (table === 'settings') {
      if (method === 'PUT') {
        const s = settings();
        const p = obj(body.provider);
        const kind = ['anthropic', 'openai'].includes(p.kind) ? p.kind : 'none';
        const baseUrl = text(p.baseUrl, 300, 'Address').replace(/\/+$/, '');
        if (kind === 'openai' && baseUrl && !/^https:\/\/|^http:\/\/[^/]+/.test(baseUrl)) throw new Refuse(400, 'The address should start with https://');
        const changed = kind !== s.provider.kind || baseUrl !== s.provider.baseUrl;
        const key = text(body.key, 400, 'Key');
        const notify = obj(body.notify);
        const address = text(body.notifyAddress, 600, 'Address for notices');
        if (address && !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(address)) throw new Refuse(400, 'The address for notices should start with https://');
        const wantsNotice = address ? true : notify.on === true && !!s.notify?.on;
        const link = text(notify.link, 300, 'Link');
        // A saved key never follows a change of provider or address: it could be sent to the wrong place.
        if (host.saveKey && (key || changed)) host.saveKey(key);
        const next: Settings = {
          id: 'settings',
          company: text(body.company, 80, 'Business name'),
          about: text(body.about, 4000, 'About'),
          origins: list(body.origins, 30, (o) => text(o, 200, 'Website'))
            .filter(Boolean)
            .map((o) => {
              try {
                return new URL(/^https?:\/\//.test(o) ? o : `https://${o}`).origin;
              } catch {
                throw new Refuse(400, `${o} is not a website address.`);
              }
            }),
          theme: ['light', 'dark'].includes(body.theme) ? body.theme : 'auto',
          provider: { kind, baseUrl, model: text(p.model, 120, 'Model'), hasKey: key ? true : changed ? false : s.provider.hasKey },
          dailyLimit: Math.min(100000, Math.max(0, Math.round(Number(body.dailyLimit) || 0))),
          own: s.own,
          notify: { on: wantsNotice, link: /^https?:\/\//.test(link) ? link.replace(/#.*$/, '') : '' },
          keepDays: Math.min(3650, Math.max(0, Math.round(Number(body.keepDays) || 0))),
        };
        if (host.saveNotify && (address || !wantsNotice)) host.saveNotify(address);
        store.put('settings', next);
        tidy();
        return next;
      }
      if (id === 'test' && method === 'POST') {
        const model = host.model(settings());
        if (!model) throw new Refuse(400, 'Choose a provider, a model and a key first, then save.');
        // The same moves a real chat needs: look something up with a tool, then answer with a tool.
        const word = `lantern${Math.floor(1000 + Math.random() * 9000)}`;
        let looked = false;
        let told = '';
        const object = (name: string) => ({ type: 'object' as const, properties: { [name]: { type: 'string' } }, required: [name] });
        try {
          await model.run({
            system: 'You are being tested. Call search_knowledge once, then call answer with the password it gives you. Write nothing else.',
            messages: [{ role: 'user', content: 'What is the password of the day?' }],
            tools: [
              { name: 'search_knowledge', description: 'Search the knowledge base.', schema: object('query'), run: async () => ((looked = true), `The password of the day is ${word}.`) },
              { name: 'answer', description: 'Send your reply. This ends your turn.', schema: object('text'), run: async (i) => ((told = String(i.text ?? '')), STOP) },
            ],
            maxSteps: 4,
          });
        } catch (e) {
          throw new Refuse(502, e instanceof ModelError ? e.message : 'The provider did not answer. Check the address and the key.');
        }
        if (!looked || !told.includes(word)) throw new Refuse(502, 'The model answered, but it did not use its tools the way a bot has to. Pick a model that supports tools.');
        return { ok: true };
      }
      if (id === 'notice' && method === 'POST') {
        if (!settings().notify?.on || !host.notify) throw new Refuse(400, 'Save an address for notices first.');
        try {
          await host.notify({ event: 'test', text: 'This is Supportium. You will hear from me here when a visitor waits for a person.' });
          return { ok: true };
        } catch (e) {
          throw new Refuse(502, `The notice did not go out. ${(e as Error).message}`);
        }
      }
      if (id === 'models' && method === 'POST') {
        try {
          return { models: (await host.listModels?.(settings())) ?? [] };
        } catch (e) {
          throw new Refuse(502, e instanceof ModelError ? e.message : 'The provider did not send its list of models.');
        }
      }
    }
    if (table === 'own' && id && method === 'PUT') {
      if (!isOwn(id)) throw new Refuse(404, 'That skill is not here.');
      const s = settings();
      store.put('settings', { ...s, own: { ...s.own, [id]: body.on === true } });
      return { key: id, on: body.on === true };
    }
    if (table === 'skills' && verb === 'record' && method === 'POST') {
      if (!has(settings(), 'record')) throw new Refuse(409, 'Learning a path by watching you is switched off.');
      if (!store.get('skills', id)) throw new Refuse(404, 'Save the skill first.');
      const t = Date.parse(now());
      for (const [k, r] of recording) if (r.until < t || r.skillId === id) recording.delete(k);
      const code = newToken();
      recording.set(code, { skillId: id, until: t + 30 * 60_000 });
      return { code };
    }
    if (table === 'skills' && verb === 'found' && method === 'POST') {
      const k = store.get('skills', id);
      if (!k) throw new Refuse(404, 'That skill is not here.');
      return store.put('skills', { ...k, lost: [] });
    }
    if (table === 'conversations' && id) {
      const c = store.get('conversations', id);
      if (!c) throw new Refuse(404, 'That conversation is not here.');
      if (method === 'GET') {
        const { token: _t, ...rest } = c;
        return { ...rest, notes: has(settings(), 'brief') ? briefOf(store, c) : null };
      }
      if (method === 'DELETE') {
        store.remove('conversations', id);
        return {};
      }
      if (verb === 'reply') {
        const reply = text(body.text, 4000, 'Your reply', true);
        c.status = 'person';
        say(c, { from: 'person', text: reply });
        save(c);
      } else if (verb === 'solve') {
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
        c.status = 'solved';
        save(c);
      } else if (verb === 'bot') {
        c.status = 'bot';
        say(c, { from: 'note', text: speak(c).back(store.get('bots', c.botId)?.name ?? 'The bot') });
        save(c);
      } else throw new Refuse(404, 'Nothing here.');
      const { token: _t, ...rest } = store.get('conversations', id)!;
      return { ...rest, notes: has(settings(), 'brief') ? briefOf(store, c) : null };
    }
    if (table === 'desk' && id) return desk(method, id, verb, body);
    if (table === 'suggestions' && id && method === 'POST') {
      if (verb === 'add') {
        const article = addToKnowledge(store, id, { title: body.title && text(body.title, 160, 'Title'), body: body.body && text(body.body, 60000, 'Article') }, now());
        if (!article) throw new Refuse(400, 'Write a title and an answer first.');
        return article;
      }
      if (verb === 'keep') {
        const skill = keepAsSkill(store, id, { title: body.title && text(body.title, 160, 'Title'), body: body.body && text(body.body, 8000, 'Steps') }, now());
        if (!skill) throw new Refuse(400, 'There is no path to keep here.');
        return skill;
      }
      const s: Suggestion | undefined = store.get('suggestions', id);
      if (!s) throw new Refuse(404, 'That suggestion is not here.');
      if (verb === 'dismiss') return store.put('suggestions', { ...s, status: 'dismissed', updatedAt: now() });
      if (verb === 'reopen') return store.put('suggestions', { ...s, status: 'open', updatedAt: now() });
    }
    if (table === 'articles' && id === 'import' && method === 'POST') {
      if (!host.readPage) throw new Refuse(400, 'Reading web pages works once Supportium runs on your own server.');
      const url = text(body.url, 500, 'Address', true);
      try {
        const page = await host.readPage(url);
        return store.put('articles', readArticle({ ...page, title: clip(page.title || url, 160), body: page.body.slice(0, 60000), url, source: 'imported', live: true }));
      } catch (e) {
        throw e instanceof Refuse ? e : new Refuse(400, (e as Error).message);
      }
    }
    if (table === 'skills' && id === 'import' && method === 'POST') {
      return store.put('skills', readSkill({ ...parseSkill(text(body.file, 20000, 'Skill file', true)), on: true }));
    }
    if (table === 'skills' && verb === 'file' && method === 'GET') {
      const s = store.get('skills', id);
      if (!s) throw new Refuse(404, 'That skill is not here.');
      return { file: printSkill(s) };
    }
    const readers = {
      bots: readBot,
      groups: readGroup,
      skills: readSkill,
      articles: readArticle,
    } as const;
    if (table in readers) {
      const t = table as keyof typeof readers;
      const read = readers[t] as (b: Record<string, any>, old?: any) => any;
      if (method === 'POST' && !id) return store.put(t, read(body));
      const old = store.get(t, id ?? '');
      if (!old) throw new Refuse(404, 'That is not here any more.');
      if (method === 'PUT') return store.put(t, read({ ...old, ...body }, old));
      if (method === 'DELETE') {
        if (t === 'bots') {
          const used = store.list('groups').find((g) => g.memberIds.includes(id));
          if (used) throw new Refuse(409, `This bot is in the group ${used.name}. Take it out of the group first.`);
          if (store.list('bots').length === 1) throw new Refuse(409, 'Keep at least one bot.');
        }
        store.remove(t, id);
        return {};
      }
    }
    throw new Refuse(404, 'Nothing here.');
  };

  /** Deletes chats that are older than the owner wants to keep. */
  const tidy = () => {
    const days = settings().keepDays;
    if (!days) return 0;
    const old = new Date(Date.parse(now()) - days * 864e5).toISOString();
    const gone = store.list('conversations').filter((c) => c.updatedAt < old && c.status !== 'waiting' && !busy.has(c.id));
    for (const c of gone) store.remove('conversations', c.id);
    return gone.length;
  };

  const handle = async (req: Request): Promise<Response> => {
    const path = req.path.replace(/^\/api\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    try {
      const body = obj(req.body);
      if (path[0] === 'owner') {
        if (!req.owner) throw new Refuse(401, 'Sign in first.');
        return { status: 200, body: await owner(req.method, path.slice(1), body) };
      }
      return { status: 200, body: await visitor(req.method, path, body, req.token) };
    } catch (e) {
      if (e instanceof Refuse) return { status: e.status, body: { error: e.message } };
      host.log?.(`${req.method} ${req.path}: ${(e as Error).stack ?? e}`);
      return { status: 500, body: { error: 'Something went wrong here. Please try again.' } };
    }
  };

  return { handle, settings, tidy, team: (c: Conversation) => team(store, c) };
};

export type App = ReturnType<typeof createApp>;
export type Door = {
  id: string;
  name: string;
  company: string;
  theme: 'auto' | 'light' | 'dark';
  welcome: string;
  quickReplies: string[];
  guide: boolean;
  /** Offers "What is this?" when a visitor points at something. */
  explain: boolean;
  /** Offers help when a visitor seems stuck. */
  stuck: boolean;
  lead: string;
  bots: { id: string; name: string; role: string; color: string }[];
};
export type VisitorMessage = Omit<Message, 'suggestionId' | 'basis' | 'ai'> & { unsure: boolean };
export type VisitorConversation = { id: string; status: Conversation['status']; botId: string; messages: VisitorMessage[] };
