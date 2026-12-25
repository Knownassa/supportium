import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/core/api.ts';
import { awayNow, inShort, readHours, type Hours } from '../src/core/hours.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';

const WEEK: Hours = { on: true, zone: 'Asia/Dhaka', days: [['09:00', '18:00'], ['09:00', '18:00'], ['09:00', '18:00'], ['09:00', '18:00'], ['09:00', '18:00'], null, null], until: '', note: '' };
const at = (h: Partial<Hours>, iso: string) => awayNow({ ...WEEK, ...h }, new Date(iso));

test('the hours follow the clock of the owner, over days off and breaks', () => {
  // Friday, 25 December 2026, 1 PM in Dhaka.
  assert.deepEqual(at({}, '2026-12-25T07:00:00Z'), { until: '2026-12-27T03:00:00.000Z' });
  assert.equal(at({}, '2026-12-27T03:00:00Z'), null);
  assert.equal(at({}, '2026-12-27T11:59:00Z'), null);
  assert.deepEqual(at({}, '2026-12-27T12:00:00Z'), { until: '2026-12-28T03:00:00.000Z' });
  assert.deepEqual(at({}, '2026-12-27T02:59:59Z'), { until: '2026-12-27T03:00:00.000Z' });
  // Away up to and with Tuesday the 5th.
  assert.deepEqual(at({ until: '2027-01-05' }, '2026-12-28T05:00:00Z'), { until: '2027-01-06T03:00:00.000Z' });
  assert.equal(at({ until: '2027-01-05' }, '2027-01-06T05:00:00Z'), null);
  assert.deepEqual(at({ days: [null, null, null, null, null, null, ['10:00', '12:00']] }, '2026-12-26T06:00:00Z'), { until: '2027-01-02T04:00:00.000Z' });
  assert.equal(awayNow({ ...WEEK, on: false }, new Date('2026-12-25T07:00:00Z')), null);
  assert.equal(awayNow(undefined, new Date()), null);
});

test('a night shift ends on the next day, and the clock may change in between', () => {
  const night: Partial<Hours> = { days: Array(7).fill(['20:00', '02:00']) };
  assert.equal(at(night, '2026-12-25T19:30:00Z'), null); // 1:30 AM
  assert.deepEqual(at(night, '2026-12-25T20:30:00Z'), { until: '2026-12-26T14:00:00.000Z' });
  // New York goes from UTC-5 to UTC-4 on 14 March 2027.
  assert.deepEqual(at({ zone: 'America/New_York', days: [null, ['09:00', '17:00'], null, null, null, null, null] }, '2027-03-13T12:00:00Z'), { until: '2027-03-15T13:00:00.000Z' });
});

test('hours that make no sense are refused', () => {
  const now = new Date('2026-12-25T07:00:00Z');
  assert.throws(() => readHours({ ...WEEK, zone: 'Mars/Base' }, now), /time zone/);
  assert.throws(() => readHours({ ...WEEK, days: [['9', '10:00']] }, now), /09:00/);
  assert.throws(() => readHours({ ...WEEK, days: [] }, now), /at least one day/);
  assert.throws(() => readHours({ ...WEEK, until: 'soon' }, now), /as a date/);
  assert.equal(readHours({ ...WEEK, until: '2026-12-01' }, now).until, '');
  assert.match(inShort({ ...WEEK, note: 'Call the lab.' }, now), /back on Sunday,? 27 December at 09:00 \(Asia\/Dhaka\).*Call the lab\./);
});

test('visitors and bots are told, and other settings leave the hours alone', async () => {
  const store = new MemoryStore();
  let now = new Date('2026-12-25T07:00:00Z');
  seed(store, now.toISOString());
  const asked: string[] = [];
  const app = createApp({ store, now: () => now.toISOString(), model: () => ({ run: async ({ messages, tools }) => { asked.push(messages.at(-1)!.content); await tools.find((t) => t.name === 'ask_person')!.run({ text: 'I get someone.', question: 'q' }); return ''; } }) });
  const owner = async (method: string, path: string, body?: unknown) => (await app.handle({ method, path: `/api/owner/${path}`, body, owner: true })).body as any;
  const { hours, ...rest } = await owner('PUT', 'settings', { ...app.settings(), hours: { ...WEEK, note: 'Call the lab.' } });
  assert.equal(hours.note, 'Call the lab.');
  assert.equal((await owner('PUT', 'settings', rest)).hours.zone, 'Asia/Dhaka');
  const until = '2026-12-27T03:00:00.000Z';
  assert.deepEqual(((await app.handle({ method: 'GET', path: '/api/door/main', owner: false })).body as any).away, { until, note: 'Call the lab.' });
  const { token, conversation } = (await app.handle({ method: 'POST', path: '/api/chat', body: { door: 'main' }, owner: false })).body as any;
  const say = async () => (await app.handle({ method: 'POST', path: `/api/chat/${conversation.id}/message`, body: { text: 'A person please' }, token, owner: false })).body as any;
  assert.deepEqual((await say()).away, { until, note: 'Call the lab.' });
  assert.match(asked[0], /<team_hours>\nNobody from the team is here right now/);
  now = new Date('2026-12-27T05:00:00Z');
  assert.equal((await say()).away, null);
  assert.ok(!asked[1].includes('team_hours'));
});
