// What a new Supportium starts with: one bot and the first steps, or the example shop.

import type { Store } from './store.ts';
import type { Article, Bot, Settings, Skill } from './types.ts';

export const LIME = '#c6de41';
export const BOT_COLORS = ['#c6de41', '#3fb6c9', '#ff8a5c', '#b48cff', '#ffc83d', '#ff7fae'];

/** The main bot, and the steps that set up the rest. */
export const blank = (store: Store, now: string, settings: Settings) => {
  store.put('bots', {
    id: 'bot_first', name: 'Supportium', role: 'Greets everyone, answers questions about our business and brings in the right bot or person.', instructions: '', color: LIME,
    welcome: 'Hi! What can I help you with?', quickReplies: [], beyond: 'careful', guide: true, skillIds: [], createdAt: now, updatedAt: now,
  });
  store.put('settings', { ...settings, mainId: 'bot_first', ticketDays: 7, eyes: true, onboarding: { step: 0, done: false } });
  const t = { by: 'per_owner', used: 0, createdAt: now, updatedAt: now };
  store.put('replies', { id: 'rep_hello', name: 'Say hello', text: 'Hi {name}, this is {me} from {company}. I am looking into it now.', ...t });
  store.put('replies', { id: 'rep_close', name: 'Anything else', text: 'Is there anything else I can help you with, {name}? If not, I will close {ticket}.', ...t });
};

export const seed = (store: Store, now: string) => {
  const t = { createdAt: now, updatedAt: now };
  const skill = (s: Partial<Skill> & Pick<Skill, 'id' | 'name' | 'when'>) =>
    store.put('skills', { steps: '', walkthrough: [], form: [], action: null, on: true, ...t, ...s });
  const bot = (b: Partial<Bot> & Pick<Bot, 'id' | 'name' | 'role' | 'color'>) =>
    store.put('bots', { instructions: '', welcome: '', quickReplies: [], beyond: 'careful', guide: true, skillIds: [], ...t, ...b });
  const article = (a: Pick<Article, 'id' | 'title' | 'body' | 'about' | 'collectionId'>) =>
    store.put('articles', { url: '', source: 'written', live: true, public: true, used: 0, ...t, ...a });
  store.put('collections', { id: 'col_orders', name: 'Orders and delivery', about: 'From the moment you order until it is at your door.', order: 0, ...t });
  store.put('collections', { id: 'col_prints', name: 'Photos and paper', about: 'How to get the print you had in mind.', order: 1, ...t });

  store.put('settings', {
    id: 'settings',
    company: 'Nouka Prints',
    about: 'Nouka Prints is a small photo lab. People upload photos and get prints, albums and framed pictures by post. Orders are printed in Dhaka and posted worldwide.',
    origins: [],
    theme: 'auto',
    models: { connections: [], main: null, backup: null, desk: null },
    dailyLimit: 300,
    mainId: 'bot_main',
    ticketDays: 7,
    eyes: true,
    // The example shows everything, also the skill that is off in a new workspace.
    own: { stuck: true },
  });

  const reply = (id: string, name: string, text: string, used: number) => store.put('replies', { id, name, text, by: 'per_owner', used, ...t });
  reply('rep_hello', 'Say hello', 'Hi {name}, this is {me} from {company}. I am looking into it now.', 12);
  reply('rep_order', 'Ask for the order number', 'Could you send me your order number, {name}? It starts with N and is in the email we sent you.', 9);
  reply('rep_photo', 'Ask for a photo', 'Could you send a photo of it here in the chat? Then I can start a free reprint right away.', 6);
  reply('rep_close', 'Anything else', 'Is there anything else I can help you with, {name}? If not, I will close {ticket}.', 4);

  skill({
    id: 'skl_address',
    name: 'Change a delivery address',
    when: 'Someone wants to change, fix or update the delivery address or where an order is sent.',
    steps: 'An address can be changed until the order is printed. After that, ask for a person: the parcel may need to be called back.',
    walkthrough: [
      { target: 'Addresses', say: 'Your saved addresses live here. Press Addresses.' },
      { target: 'Edit home address', say: 'Press this to change the street, city or postcode.' },
      { target: 'Save address', say: 'Check it once more, then save. Orders not yet printed switch to it.' },
    ],
  });
  skill({
    id: 'skl_reprint',
    name: 'Ask for a free reprint',
    when: 'A print, album or frame arrived damaged, bent, faded or wrong and the customer wants a reprint or replacement.',
    steps: 'Say sorry once. Reprints are free within 60 days. Show the form, then tell them the team replies within one working day.',
    form: [
      { name: 'order', label: 'Order number', type: 'text', required: true },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'what', label: 'What went wrong?', type: 'long', required: true },
    ],
  });

  bot({
    id: 'bot_main',
    name: 'Supportium',
    role: 'Greets everyone, answers general questions about Nouka Prints and brings in the right bot or person for the rest.',
    color: LIME,
    welcome: 'Hi, I am Supportium, the helper at Nouka Prints. Ask me anything, and I can show you around the page too.',
    quickReplies: ['How long does delivery take?', 'Change my delivery address', 'My print arrived damaged', 'Where is the gift receipt?', 'Show me around'],
    instructions: 'Be warm and brief. Never promise a delivery date, only the usual time.',
  });
  bot({
    id: 'bot_dak',
    name: 'Dak',
    role: 'Orders, delivery, addresses, tracking and damaged parcels.',
    color: '#3fb6c9',
    welcome: 'Hi, I am Dak. I look after orders and delivery.',
    skillIds: ['skl_address', 'skl_reprint'],
  });
  bot({
    id: 'bot_hishab',
    name: 'Hishab',
    role: 'Payments, invoices, refunds, receipts and billing.',
    color: '#ff8a5c',
    welcome: 'Hi, I am Hishab. I look after payments and invoices.',
  });

  article({
    id: 'art_delivery',
    title: 'How long delivery takes',
    about: 'Printing, posting and tracking, in days.',
    collectionId: 'col_orders',
    body: 'Prints leave our lab in 2 working days. Albums and frames take 4.\n\nInside Bangladesh the post takes 1 to 3 days. Everywhere else it takes 7 to 14 days. You get a tracking link by email the moment your parcel leaves.',
  });
  article({
    id: 'art_photo',
    title: 'Which photo size to upload',
    about: 'The smallest size that still prints sharp.',
    collectionId: 'col_prints',
    body: 'For a sharp print, upload the original file from your phone or camera, not a copy from a chat app.\n\n- 4 × 6 inch print: at least 1200 × 1800 pixels\n- 8 × 10 inch print: at least 2400 × 3000 pixels\n- Album page: at least 3000 pixels on the long side',
  });
  article({
    id: 'art_refund',
    title: 'Refunds and cancelling an order',
    about: 'Until when you can cancel, and when the money is back.',
    collectionId: 'col_orders',
    body: 'You can cancel for a full refund until your order is printed. The Cancel button on the order disappears once printing starts.\n\nRefunds go back to the card or wallet you paid with, usually within 5 working days.',
  });
  article({
    id: 'art_paper',
    title: 'Matte or glossy paper',
    about: 'Which one suits frames, albums and bright photos.',
    collectionId: 'col_prints',
    body: 'Matte has a soft surface that hides fingerprints, so it suits frames and photos people will hold. Glossy makes colours stronger, but it shows glare behind glass.',
  });
};
