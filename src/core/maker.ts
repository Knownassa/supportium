// The main bot also works for the owner: it writes new bots, and changes how others work.
// It only ever proposes. A bot starts working once the owner presses the button.

import { crew, mainBot } from './crew.ts';
import { BOT_COLORS } from './seed.ts';
import type { Store } from './store.ts';
import { clip, covered } from './text.ts';
import type { Bot, Idea } from './types.ts';

const SPARE = ['Mira', 'Rafi', 'Tara', 'Noor', 'Zoya', 'Arif', 'Lina', 'Sami'];
const big = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const flat = (s: string) => s.replace(/\s+/g, ' ').trim();

const freeName = (store: Store) => {
  const used = new Set(store.list('bots').map((b) => b.name.toLowerCase()));
  return SPARE.find((n) => !used.has(n.toLowerCase())) ?? `Bot ${store.list('bots').length + 1}`;
};
const freeColor = (store: Store) => {
  const used = store.list('bots').map((b) => b.color);
  return BOT_COLORS.find((c) => !used.includes(c)) ?? BOT_COLORS[used.length % BOT_COLORS.length];
};
export const botNamed = (store: Store, name: string) => store.list('bots').find((b) => b.name.toLowerCase() === name.trim().toLowerCase());

/** A whole new bot. What was left out is filled in, and the owner can still change it. */
export const newBot = (store: Store, given: { name?: string; role: string; instructions?: string; welcome?: string; skills?: string[] }): Idea => {
  const name = clip(flat(given.name ?? '') || freeName(store), 40);
  const role = clip(flat(given.role), 200);
  const skills = store.list('skills');
  const named = given.skills?.map((n) => skills.find((s) => s.name.toLowerCase() === n.trim().toLowerCase())?.id).filter((id): id is string => !!id);
  // Without a list, it gets the skills that are about its own job.
  const skillIds = named ?? skills.filter((s) => covered(role, `${s.name} ${s.when}`) >= 0.3).map((s) => s.id);
  return {
    name, role, color: freeColor(store), skillIds, state: 'asking',
    welcome: clip(flat(given.welcome ?? '') || `Hi, I am ${name}. How can I help?`, 400),
    instructions: clip(given.instructions?.trim() || [
      `Look after this: ${role.replace(/[.।]$/, '')}.`,
      'Look in the knowledge base first, and answer in two or three short sentences.',
      'Never guess a price, a date or a promise. When you do not know, say so and offer a person.',
      `When a question is about something else, pass it back to ${mainBot(store)?.name ?? 'the main bot'}.`,
    ].join('\n'), 6000),
  };
};
/** The same bot, working another way. */
export const otherWay = (store: Store, bot: Bot, change: { name?: string; role?: string; instructions?: string; add?: string; skills?: string[] }): Idea => {
  const skills = store.list('skills');
  return {
    botId: bot.id, color: bot.color, welcome: bot.welcome, state: 'asking',
    name: clip(flat(change.name ?? '') || bot.name, 40),
    role: clip(flat(change.role ?? '') || bot.role, 200),
    instructions: clip(change.instructions?.trim() || [bot.instructions, change.add].filter(Boolean).join('\n'), 6000),
    skillIds: change.skills?.map((n) => skills.find((s) => s.name.toLowerCase() === n.trim().toLowerCase())?.id).filter((id): id is string => !!id) ?? null,
  };
};

const MAKE = /\b(?:make|create|add|build|set ?up|need|want|hire|start)\b.{0,40}?\bbot\b|\bnew bot\b|^\W*(?:a|another) bot\b|বট.{0,24}(?:বানা|তৈরি|যোগ|লাগবে|চাই)|নতুন.{0,12}বট/i;
const NAMED = /\b(?:called|named|name(?:d)? it|by the name of)\s+["“']?([\p{L}\p{M}][\p{L}\p{M}\p{N}-]{0,30})["”']?/iu;
const JOB = /\bbot\b.*?\b(?:for|about|that|who|which|to)\s+(.{3,})$/i;
const KIND = /\b(?:an?|new|another)\s+((?:(?!\b(?:new|bot|another)\b)[\p{L}\p{N}-]+\s+){1,4})bot\b/iu;
const ORDER = /^\W*(?:please\s+)?(?:tell|ask|teach|let)\s+(\S+)\s+(?:to\s+|that\s+)?(.{4,})$|^\W*(\S+)\s+(?:should|must|has to|needs to|may|can(?:not|'t)?)\s+(.{4,})$/i;

/** What the owner wants from the team, read without an AI model. */
export const wish = (store: Store, said: string): { text: string; idea?: Idea } | null => {
  const words = flat(said);
  if (/\?\s*$/.test(words) && !/^\W*(can|could|will|would) you\b/i.test(words)) return null;
  if (MAKE.test(words)) {
    const name = NAMED.exec(words)?.[1];
    const rest = words.replace(NAMED, ' ').replace(/[\s.!?।]+$/, '');
    const job = flat(JOB.exec(rest)?.[1] ?? KIND.exec(rest)?.[1] ?? '').replace(/^(?:it|which|that|and|to|answers? (?:questions|things) about|handles?|looks? after|helps? with|deals? with|takes? care of)\s+/i, '');
    if (!job) return { text: 'Sure. What should it look after? Say it in one line, like “Make a bot for returns and refunds”.' };
    const idea = newBot(store, { name: name && big(name), role: `${big(job)}.` });
    return { text: `Here is ${idea.name}. Change what you like, then put it to work.`, idea };
  }
  const m = ORDER.exec(words);
  const bot = m && botNamed(store, (m[1] ?? m[3]).replace(/[,:]$/, ''));
  if (!bot) return null;
  const rule = m[2] ?? words.slice(words.indexOf(m[3]) + m[3].length).trim().replace(/^should\s+/i, '');
  const idea = otherWay(store, bot, { add: `${big(rule.replace(/[.।]$/, ''))}.` });
  return { text: `I added that to how ${bot.name} works. Press the button, and it holds from the next chat.`, idea };
};

/** What a model reads when it is the owner who writes. */
export const deskRules = (store: Store) => {
  const main = mainBot(store);
  return `You are talking with the owner of the business, not with a visitor. You are the main bot: you open every chat, and you run the other bots.
- When the owner asks something a visitor could ask, answer it just as you would answer a visitor. They are trying you out.
- When the owner wants a new bot, call make_bot. Write it whole: a short name, one line on what it is for, and clear instructions of four to eight short lines, on what it looks after, how it should talk, what it must never do and when to bring in a person. Do not ask more than one question first.
- When the owner wants a bot, or you, to work in another way, call change_bot with its complete new instructions, keeping what still holds.
- Nothing changes until the owner presses the button under your message. Never say that it is done.
How each bot works now:
${crew(store).map((b) => `<bot name="${b.name}"${b.id === main?.id ? ' main="yes"' : ''}>\nFor: ${b.role}\n${b.instructions || 'No instructions yet.'}\n</bot>`).join('\n')}`;
};
