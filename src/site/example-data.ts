// Yesterday at the example shop, played through the same code a real visitor uses.

import type { Model } from '../core/model.ts';
import { seed } from '../core/seed.ts';
import { openTab } from './tab.ts';

export const openExample = async (model: () => Model | null) => {
  const past = Date.now() - 26 * 3600e3;
  let shift = past;
  let live = false;
  const tab = openTab((store) => seed(store, new Date(past - 9 * 864e5).toISOString()), () => (live ? model() : null), () => new Date(live ? Date.now() : (shift += 41e3)));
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
  const { person: tanim } = await tab.call('POST', '/api/owner/team', { name: 'Tanim Das', email: 'tanim@nouka.example' }, undefined, true);
  const e = await visit('Can you wrap a print as a gift?');
  await e.post('person', {});
  await e.post('ticket', { name: 'Mitu Rahman', email: 'mitu@example.com', about: 'Can you wrap a print as a gift?' });
  await tab.call('POST', `/api/owner/conversations/${e.id}/reply`, { text: 'Yes, in recycled paper with a card. Shall I add it to your order?' }, undefined, tanim.id);
  await e.post('message', { text: 'Yes please, for N-1042.' });
  const f = await visit('Which paper is best for old photos?');
  await f.post('person', {});
  await f.post('ticket', { name: 'Arif Hossain', email: 'arif@example.com', about: 'I ordered glossy by mistake. Can you still print it on matte?' });
  live = true;
  return tab;
};
