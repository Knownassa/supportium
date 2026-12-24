// Who works for the business: one main bot that opens every chat, and the bots it brings in.

import type { Store } from './store.ts';
import type { Bot, Conversation, Group, Skill } from './types.ts';

/** The door every website opens. Its script names no bot. */
export const MAIN = 'main';

const settingsOf = (store: Store) => store.get('settings', 'settings');

/** The bot that opens every chat. An install from before 1.6 never chose one, so whoever greeted visitors goes on. */
export const mainBot = (store: Store): Bot | undefined => {
  const bots = store.list('bots');
  const by = (id?: string) => bots.find((b) => b.id === id);
  return by(settingsOf(store)?.mainId) ?? by(store.list('groups').find((g) => by(g.leadId))?.leadId) ?? by('bot_first') ?? bots[0];
};

/** The main bot, then everyone it may bring in. */
export const crew = (store: Store): Bot[] => {
  const main = mainBot(store);
  return main ? [main, ...store.list('bots').filter((b) => b.id !== main.id && !b.off)] : [];
};

export const groupBots = (store: Store, group: Group) =>
  [group.leadId, ...group.memberIds.filter((id) => id !== group.leadId)]
    .map((id) => store.get('bots', id))
    .filter((b): b is Bot => !!b);

/**
 * Who answers at a door. Scripts from before 1.6 name a bot or a group in data-bot, and keep working:
 * the main bot's own name, a group it leads, or a bot that is gone all open the main chat.
 */
export const behind = (store: Store, door: string): { bots: Bot[]; group?: Group; main: boolean } => {
  const main = mainBot(store);
  const group = store.get('groups', door);
  const own = group && groupBots(store, group);
  if (own?.length && own[0].id !== main?.id) return { bots: own, group, main: false };
  const bot = store.get('bots', door);
  if (bot && bot.id !== main?.id) return { bots: [bot], main: false };
  return { bots: crew(store), main: true };
};

export const team = (store: Store, c: Conversation) => behind(store, c.door).bots;

/** Every skill, unless the owner picked some for this bot. */
export const hasSkill = (bot: Pick<Bot, 'skillIds' | 'picks'>, id: string) => (bot.picks || bot.skillIds.length ? bot.skillIds.includes(id) : true);
export const botSkills = (store: Store, bot: Bot): Skill[] => store.list('skills').filter((s) => s.on && hasSkill(bot, s.id));
