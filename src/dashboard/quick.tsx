// What the message fields offer: saved replies, articles, help with writing, signs, and commands.
import { useMemo, useState } from 'react';
import { fillIn, type Found, type Way } from '../core/assist.ts';
import { clip } from '../core/text.ts';
import type { Conversation, Saved } from '../core/types.ts';
import { count, useDesk, type State } from './client.ts';
import { sift, type Item, type Panel, type Writing } from './palette.tsx';
import { Avatar, Face, Icon } from './ui.tsx';

const SIGNS: [string, string][] = [
  ['👍', 'thumbs up'], ['🙏', 'thank you'], ['😊', 'smile'], ['🎉', 'party'], ['❤️', 'heart'], ['✅', 'done'], ['👋', 'wave'], ['🙌', 'hooray'],
  ['😅', 'phew'], ['🤔', 'thinking'], ['😔', 'sorry'], ['👀', 'looking'], ['💡', 'idea'], ['⚠️', 'careful'], ['⭐', 'star'], ['🔥', 'fire'],
  ['📦', 'parcel'], ['🚚', 'delivery'], ['💳', 'card'], ['🧾', 'receipt'], ['🕐', 'time'], ['📅', 'date'], ['📷', 'photo'], ['🔗', 'link'],
];
const signs: Panel = { id: 'signs', icon: 'smile', label: 'Emoji', signs: true, empty: '', items: () => SIGNS.map(([s, name]) => ({ key: name, name, picture: s, run: (w) => w.insert(`${s} `) })) };

const WAYS: [Way, string, string][] = [
  ['fix', 'Fix mistakes', 'Spelling and grammar only'], ['short', 'Make it shorter', 'About half as long'], ['clear', 'Make it clearer', 'Short sentences, plain words'],
  ['warm', 'Make it friendlier', 'Warmer, with nothing promised'], ['their', 'Put it in the visitor’s language', 'Translated from what you wrote'],
];

/** A saved reply gets its name from whoever has just written it. */
const SaveIt = ({ w, done }: { w: Writing; done: () => void }) => {
  const { call, act, go, state: s } = useDesk();
  const [name, setName] = useState('');
  if (!w.text) return <p>{s.me.role === 'owner' ? <button type="button" className="link" onClick={() => go('setup', 'replies')}>Change or add replies</button> : 'Write a reply first, and you can save it here.'}</p>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); void act(() => call('POST', 'replies', { name, text: w.text }), 'Saved for your whole team').then((r) => r && done()); }}>
      <input id="savename" value={name} maxLength={40} placeholder="Name it, to save what you wrote" aria-label="Name for what you wrote" autoComplete="off" onChange={(e) => setName(e.target.value)} />
      <button type="submit" disabled={!name.trim()}>Save</button>
    </form>
  );
};

/** Everything for a visitor's chat. */
export const useChatTools = (c: (Conversation & { notes: unknown }) | null) => {
  const { state: s, call, go } = useDesk();
  const id = c?.id ?? '';
  return useMemo(() => {
    const by = { name: c?.ticket?.name ?? '', me: s.me.name, company: s.settings.company, ticket: c?.ticket?.number ?? 0 };
    const say = (r: Saved): Item => ({
      key: r.id, icon: 'saved', name: r.name, about: clip(fillIn(r.text, by), 90), find: r.text,
      run: (w) => { w.insert(fillIn(r.text, by)); void call('POST', `replies/${r.id}/used`).catch(() => {}); },
    });
    const saved = s.replies.map(say);
    const find = async (q: string): Promise<Item[]> => ((await call('POST', `conversations/${id}/find`, { q })).found as Found[]).map((f) => ({
      key: f.id, icon: 'knowledge', name: f.title, about: clip(f.text.replace(/\*\*/g, ''), 90), run: (w) => w.insert(f.text), ...(f.link && { also: { label: 'Link', run: (w: Writing) => w.insert(`[${f.title.replace(/[[\]]/g, '')}](${f.link})`) } }),
    }));
    const reword = (how: Way, text: string) => async () => (await call('POST', `conversations/${id}/reword`, { how, text })).text as string;
    const panels: Panel[] = [
      { id: 'saved', icon: 'saved', label: 'Saved replies', search: 'Find a saved reply', items: (q) => sift(saved, q), empty: 'No saved reply fits.', foot: (w, done) => <SaveIt w={w} done={done} /> },
      { id: 'articles', icon: 'knowledge', label: 'Articles', search: 'Look in your knowledge base', items: find, empty: 'No article fits. Try other words.' },
      {
        id: 'write', icon: 'spark', label: 'Help with writing', empty: '',
        items: () => !s.writes ? [{ key: 'none', icon: 'learning', name: s.me.role === 'owner' ? 'Connect an AI model first' : 'No AI model yet', about: s.me.role === 'owner' ? 'Then it writes a first draft, fixes mistakes and translates' : 'The owner can connect one, and it helps you write', run: () => s.me.role === 'owner' && go('setup', 'models') }] : [
          { key: 'draft', icon: 'spark', name: 'Write a reply for me', about: 'From your articles and this chat, for you to read first', run: (w) => void w.rewrite(async () => (await call('POST', `conversations/${id}/draft`)).text, 'Your model wrote this. Read it before you send it.') },
          ...WAYS.map(([k, name, about]): Item => ({ key: k, icon: 'pencil', name, about, run: (w) => { if (w.text) void w.rewrite(reword(k, w.text), 'Your model changed the words.'); } })),
        ],
      },
      signs,
    ];
    return { panels, saved, find };
  // The chat's messages do not matter here, only who it is with.
  }, [id, c?.ticket?.name, c?.ticket?.number, s.replies, s.writes, s.me, s.settings.company, call, go]);
};

/** The owner's own chat with the main bot: places to go, and things to begin. */
export const useOwnTools = (door: string, mode: (m: 'ask' | 'teach' | 'make') => void, more: { make?: boolean; clear?: () => void; tryIt: () => void }) => {
  const { state: s, go } = useDesk();
  const waiting = s.conversations.filter((c) => c.status === 'waiting');
  const to = (key: string, icon: string, name: string, about: string, run: () => void, find = ''): Item => ({ key, icon, name, about, run, find });
  const commands: Item[] = [
    ...(waiting.length ? [to('waiting', 'ticket', 'Answer the next visitor', `${count(waiting.length, 'person', 'people')} waiting`, () => go('inbox', waiting.at(-1)!.id), 'ticket inbox chat reply')] : []),
    to('teach', 'learning', 'Teach an answer', 'Every bot knows it from then on', () => mode('teach'), 'learn knowledge'),
    ...(more.make ? [to('bot', 'bots', 'New bot', 'Say what it should look after', () => mode('make'), 'make create')] : []),
    to('article', 'knowledge', 'Write an article', 'For your bots and your help center', () => go('knowledge', 'new'), 'new knowledge help'),
    to('skill', 'skills', 'New skill', 'Steps, a path on your website, a form or an API', () => go('skills', 'new'), 'make create api'),
    to('try', 'eye', 'Try it as a visitor', 'Opens the chat your visitors see', more.tryIt, 'test preview'),
    to('replies', 'saved', 'Saved replies', `${s.replies.length ? count(s.replies.length, 'reply', 'replies') : 'None yet'}, for everyone who answers`, () => go('setup', 'replies'), 'canned template'),
    to('people', 'people', 'Add a teammate', 'They answer visitors with their own name', () => go('setup', 'people'), 'invite person team'),
    to('numbers', 'analytics', 'See the numbers', 'Chats, answers and tokens', () => go('analytics'), 'analytics report usage'),
    to('look', 'home', 'Change the look', 'Logo and colour of your chat', () => go('setup', 'brand'), 'brand colour color logo'),
    ...(more.clear ? [to('clear', 'bin', 'Clear this chat', 'What was said between you two', more.clear, 'delete empty')] : []),
  ];
  const names: Item[] = s.bots.filter((b) => b.id !== s.mainId && b.id !== door).map((b) => ({ key: b.id, name: b.name, about: b.role, picture: <Face color={b.color} size={34} />, run: (w) => w.insert(`@${b.name} `) }));
  return { commands, names };
};
/** The bot that is named first, and what is left to say to it. */
export const botIn = (text: string, s: State) => {
  const bot = [...s.bots].sort((a, b) => b.name.length - a.name.length).find((b) => text.toLowerCase().startsWith(`@${b.name.toLowerCase()}`) && !/[\p{L}\p{N}]/u.test(text[b.name.length + 1] ?? ''));
  const rest = bot ? text.slice(bot.name.length + 1).replace(/^[\s,:]+/, '') : '';
  return bot && rest ? { to: bot.id, text: rest } : { text };
};

/** Everyone who can be named in a note. */
export const useNames = (): Item[] => {
  const { state: s } = useDesk();
  return s.people.filter((p) => p.id !== s.me.id).map((p) => ({ key: p.id, name: p.name, about: p.position || (p.role === 'owner' ? 'Owner' : 'Your team'), picture: <Avatar p={p} size={34} />, run: (w) => w.insert(`@${p.name} `) }));
};

/** An article that answers what the visitor just asked, one press away. */
export const Hunch = ({ f, w, off }: { f: Found; w: Writing; off: () => void }) => (
  <p className="hunch"><Icon name="knowledge" size={18} /><span>May answer this: <b>{f.title}</b></span><button type="button" onClick={() => w.insert(f.text)}>Use it</button><button type="button" className="off" aria-label="Not this one" onClick={off}><Icon name="x" size={15} /></button></p>
);
