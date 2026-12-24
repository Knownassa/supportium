// Skills to start from. The owner picks one, changes the words and saves it.

import type { Skill } from './types.ts';

export type Starter = Pick<Skill, 'name' | 'when' | 'steps' | 'walkthrough' | 'form' | 'action'>;
const starter = (s: Partial<Starter> & Pick<Starter, 'name' | 'when' | 'steps'>): Starter => ({ walkthrough: [], form: [], action: null, ...s });

export const STARTERS: Starter[] = [
  starter({
    name: 'Look up an order', when: 'Someone asks where their order is, or what its status is.',
    steps: 'Ask for the order number if you do not have it. Say the status in one sentence, then what happens next. Never read out an address or a phone number.',
    action: { method: 'GET', url: 'https://your-shop.com/api/orders/{order}', params: [{ name: 'order', about: 'The order number, as the customer wrote it' }], confirm: false },
  }),
  starter({
    name: 'Start a return', when: 'Someone wants to return or exchange something they bought.',
    steps: 'Say how many days they have for a return. Then show the form. The team replies with a label.',
    form: [{ name: 'order', label: 'Order number', type: 'text', required: true }, { name: 'email', label: 'Email', type: 'email', required: true }, { name: 'why', label: 'What would you like to return, and why?', type: 'long', required: true }],
  }),
  starter({
    name: 'Change a password', when: 'Someone forgot their password, or wants to change it.',
    steps: 'Show the way. Never ask for the password, and never accept one in the chat.',
    walkthrough: [{ target: 'Sign in', say: 'Press Sign in.' }, { target: 'Forgot password', say: 'Press this, and you get an email with a link.' }],
  }),
  starter({
    name: 'Book a time', when: 'Someone wants to book, plan a visit or have a call.',
    steps: 'Show the form, and say that the team confirms the time by email.',
    form: [{ name: 'name', label: 'Name', type: 'text', required: true }, { name: 'email', label: 'Email', type: 'email', required: true }, { name: 'time', label: 'Which day and time suit you?', type: 'text', required: true }],
  }),
  starter({
    name: 'Report something broken', when: 'Something on the website does not work, shows an error or looks wrong.',
    steps: 'Say sorry once. Ask what they pressed and what happened instead, with the form.',
    form: [{ name: 'did', label: 'What were you doing?', type: 'long', required: true }, { name: 'saw', label: 'What happened instead?', type: 'long', required: true }, { name: 'email', label: 'Email, if you want an answer', type: 'email', required: false }],
  }),
  starter({
    name: 'Ask about a large order', when: 'Someone asks for a price for many items, for a company or for an event.',
    steps: 'Do not name a price. Show the form, and say when the team replies.',
    form: [{ name: 'email', label: 'Email', type: 'email', required: true }, { name: 'what', label: 'What do you need, and how many?', type: 'long', required: true }, { name: 'when', label: 'When do you need it?', type: 'text', required: false }],
  }),
];
