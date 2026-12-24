// What the person who takes over reads first, worked out from the chat itself.

import { gist } from './attach.ts';
import type { Store } from './store.ts';
import { clip, words } from './text.ts';
import type { Conversation } from './types.ts';

export interface Brief {
  /** In the bot's own words, when a model wrote it. */
  said?: string;
  asked: string;
  tried: string[];
  page: string;
  pointed?: string;
}

const plain = (s: string) => clip(s.replace(/\*\*/g, '').trim().replace(/\s*\n+\s*/g, ', ').replace(/\s+/g, ' '), 220);

export const briefOf = (store: Store, c: Conversation): Brief | null => {
  // Only what happened before a person joined.
  const joined = c.messages.findIndex((m) => m.from === 'person');
  const before = joined < 0 ? c.messages : c.messages.slice(0, joined);
  const visitor = before.filter((m) => m.from === 'visitor');
  if (!visitor.length) return null;
  // "Thanks" or "talk to a person" says little, so take the last message with something in it.
  const asked = visitor.findLast((m) => words(gist(m)).length > 1 && !/\b(person|human)\b/i.test(m.text)) ?? visitor.at(-1)!;
  const tried: string[] = [];
  for (const m of before) {
    if (m.from !== 'bot') continue;
    const who = store.get('bots', m.botId ?? '')?.name ?? 'The bot';
    const how = m.helped === false ? ', and it did not help' : '';
    if (m.guide) tried.push(`${who} showed the way to “${clip(m.guide.goal, 80)}”${m.guide.state === 'done' ? '' : ', but it was not followed'}${how}`);
    else if (m.sources?.length) tried.push(`${who} answered from “${m.sources[0].title}”${how}`);
    else if (m.basis === 'general' || m.basis === 'page') tried.push(`${who} answered without an article${how}`);
  }
  const pointed = before.findLast((m) => m.pin)?.pin?.label;
  return { ...(c.brief && { said: c.brief }), asked: plain(gist(asked)), tried: [...new Set(tried)].slice(-4), page: c.page, ...(pointed && { pointed }) };
};
