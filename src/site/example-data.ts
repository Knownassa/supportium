// Yesterday at the example shop, played through the same code a real visitor uses.

import type { Model } from '../core/model.ts';
import { seed } from '../core/seed.ts';
import type { Store } from '../core/store.ts';
import { openTab } from './tab.ts';

/** The shop, with a public help center and one longer article to look at. */
const fill = (store: Store, now: string) => {
  seed(store, now);
  const t = { createdAt: now, updatedAt: now };
  store.put('settings', { ...store.get('settings', 'settings')!, help: { on: true, title: 'Nouka help center', intro: 'How can we help with your prints?', color: '#c6de41', logo: '', door: 'grp_front', base: '' } });
  store.put('articles', {
    id: 'art_care', title: 'Hang and look after a framed print', about: 'Where to hang it, how to clean it, and what to keep it away from.', url: '', source: 'written', live: true, public: true, collectionId: 'col_prints', used: 3, votes: { yes: 14, no: 1 }, ...t,
    body: '## Hang it\n\n1. Hold the frame against the wall and mark the top edge with a pencil.\n2. Measure from the top edge down to the hook on the back.\n3. Put the nail that far below your mark, a little upwards.\n\n> [!TIP]\n> A strip of painter’s tape on the wall shows you the place before you make a hole.\n\n## Clean it\n\nWipe the glass with a dry, soft cloth. For a stain, spray the **cloth** and not the glass, so that nothing runs behind the frame.\n\n> [!WARNING]\n> Keep a framed print out of direct sun and away from a bathroom. Light and damp both take the colour out.\n\n## If the glass breaks\n\nWithin 60 days we send a new one for free. Ask in the chat for a *free reprint*.',
  });
};

/** Three months of numbers, the same every time, so that the analytics have something to show. */
const numbers = (store: Store) => {
  let n = 7;
  const chance = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i <= 180; i++) {
    const day = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    const busy = (1 - i / 260) * ([5, 6].includes(new Date(day).getUTCDay()) ? 0.55 : 1) * (i ? 1 : 0.45);
    for (const [botId, share] of [['bot_nila', 14], ['bot_dak', 9], ['bot_hishab', 5]] as const) {
      const chats = Math.round(share * busy * (0.7 + chance() * 0.6));
      if (!chats) continue;
      const person = Math.round(chats * (0.1 + i / 1400 + chance() * 0.08));
      const yes = Math.round(chats * 0.42 * chance() + 0.4);
      const replies = Math.round(chats * (2.1 + chance()));
      store.put('counts', { id: `${day}|${botId}`, day, botId, chats, person, yes, no: chance() < 0.3 ? 1 : 0, by: { knowledge: Math.round(replies * 0.62), skill: Math.round(replies * 0.14), page: Math.round(replies * 0.11), general: Math.round(replies * 0.04), none: Math.round(replies * (0.03 + i / 2400)), person: person * 2 } });
      store.put('usage', { id: `${day}|${botId}`, day, on: 'Example', model: 'example-medium', botId, who: 'visitors', plan: false, calls: Math.round(replies * 1.3), replies, in: replies * Math.round(1900 + chance() * 700), out: replies * Math.round(170 + chance() * 90), read: replies * Math.round(1500 + chance() * 400), write: 0 });
    }
    // The owner tries things now and then, and has an article improved.
    for (const [who, odds] of [['owner', 0.5], ['writing', 0.2]] as const) if (chance() < odds) store.put('usage', { id: `${day}|${who}`, day, on: 'Example', model: 'example-medium', botId: who === 'owner' ? 'bot_nila' : '', who, plan: false, calls: 3, replies: who === 'owner' ? 3 : 0, in: Math.round(4000 + chance() * 6000), out: Math.round(500 + chance() * 900), read: Math.round(chance() * 5000), write: 0 });
  }
  store.put('settings', { ...store.get('settings', 'settings')!, prices: { 'example-medium': { in: 1, out: 5, read: 0.1 }, 'example-small': { in: 0.1, out: 0.5, read: 0.01 } } });
};

export const openExample = async (model: () => Model | null) => {
  const past = Date.now() - 26 * 3600e3;
  let shift = past;
  let live = false;
  let kept: Store;
  const tab = openTab((store) => { kept = store; fill(store, new Date(past - 9 * 864e5).toISOString()); numbers(store); }, () => (live ? model() : null), () => new Date(live ? Date.now() : (shift += 41e3)));
  const page = { title: 'Nouka Prints', path: '/orders', headings: ['Your orders'], items: [{ ref: 'e900', role: 'button', label: 'Order again' }] };
  const visit = async (...lines: string[]) => {
    const { conversation, token } = await tab.call('POST', '/api/chat', { door: 'grp_front' });
    let c = conversation;
    for (const text of lines) c = await tab.call('POST', `/api/chat/${c.id}/message`, { text, page }, token);
    shift += 34 * 60e3;
    return { id: c.id as string, last: c.messages.at(-1), post: (what: string, body: unknown) => tab.call('POST', `/api/chat/${c.id}/${what}`, body, token) };
  };
  const a = await visit('How long does delivery take to Chattogram?');
  await a.post('helped', { messageId: a.last.id, helped: true });
  await visit('Can you print a photo on wood?');
  const b = await visit('Matte or glossy for a frame?');
  await b.post('helped', { messageId: b.last.id, helped: true });
  await visit('Do you print photos on wood');
  const d = await visit('My album arrived damaged');
  await d.post('form', { messageId: d.last.id, values: { order: 'N-1009', email: 'visitor@example.com', what: 'The cover is bent at one corner.' } });
  // Two people look after the shop's visitors. One of them is in a chat already.
  await tab.call('PUT', '/api/owner/me', { name: 'Rupa Akter' }, undefined, true);
  const owner = (method: string, path: string, body: unknown) => tab.call(method, `/api/owner/${path}`, body, undefined, true);
  const { person: tanim } = await tab.call('POST', '/api/owner/team', { name: 'Tanim Das', email: 'tanim@nouka.example' }, undefined, true);
  const e = await visit('Can you wrap a print as a gift?');
  await e.post('person', {});
  await e.post('ticket', { name: 'Mitu Rahman', email: 'mitu@example.com', about: 'Can you wrap a print as a gift?' });
  await tab.call('POST', `/api/owner/conversations/${e.id}/reply`, { text: 'Yes, in recycled paper with a card. Shall I add it to your order?' }, undefined, tanim.id);
  await e.post('message', { text: 'Yes please, for N-1042.' });
  const f = await visit('I ordered the wrong paper');
  await f.post('person', {});
  await f.post('ticket', { name: 'Arif Hossain', email: 'arif@example.com', about: 'I ordered glossy by mistake. Can you still print it on matte?' });
  const { person: lamia } = await owner('POST', 'team', { name: 'Lamia Noor', email: 'lamia@nouka.example' });
  const orders = await owner('POST', 'teams', { name: 'Orders', color: '#3fb6c9', memberIds: [tanim.id, lamia.id] });
  const billing = await owner('POST', 'teams', { name: 'Billing', color: '#ff8a5c', memberIds: ['per_owner'] });
  await owner('PUT', 'bots/bot_dak', { teamId: orders.id });
  await owner('PUT', 'bots/bot_hishab', { teamId: billing.id });
  // What these chats would have taken with a model.
  for (const [i, c] of kept!.list('conversations').entries()) {
    const said = c.messages.filter((m) => m.from === 'bot').length;
    if (said) kept!.put('conversations', { ...c, used: { in: said * 2100 + i * 380, out: said * 214 + i * 17, read: said * 1690, write: 0 } });
  }
  live = true;
  return tab;
};
