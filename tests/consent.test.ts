// Nobody sees a visitor's screen before the visitor said yes, and every answer is written down.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp, type Host, type VisitorConversation } from '../src/core/api.ts';
import { STOP, type Model } from '../src/core/model.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';

const SHOT = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4QA6RXhpZgAATU0AKgAAAAgAAgEPAAIAAAAMAAAAJgESAAMAAAABAAYAAAAAAABTZWNyZXRQaG9uZQD//gAOaGlkZGVuIHdvcmRz/9sAQwAbEhQXFBEbFxYXHhwbIChCKyglJShROj0wQmBVZWRfVV1baniZgWpxkHNbXYW1hpCeo6utq2eAvMm6pseZqKuk/9sAQwEcHh4oIyhOKytOpG5dbqSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSk/8AAEQgADAAQAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/aAAwDAQACEQMRAD8AZRRRXEeif//Z';
const page = (picture = '') => ({ title: 'Orders', path: '/orders', headings: [], items: [{ ref: 'e1', role: 'button', label: 'Pay', at: 'top right' }], ...(picture && { picture }) });

/** Asks to see the screen whenever it may, and answers from the picture once it has one. */
const curious = () => {
  const turns: { tools: string[]; saw: unknown; asked: string }[] = [];
  const model: Model = {
    async run(r) {
      const look = r.tools.find((t) => t.name === 'look_at_page');
      const saw = look && (await look.run({ say: 'May I look at your screen?' }));
      turns.push({ tools: r.tools.map((t) => t.name), saw, asked: JSON.stringify(r.messages) });
      if (saw === STOP) return '';
      await r.tools.find((t) => t.name === 'answer')!.run({ text: 'The blue button on the right.', based_on: 'page', article_ids: [] });
      return '';
    },
  };
  return { turns, model };
};
const setup = (extra: Partial<Host> = {}) => {
  const store = new MemoryStore();
  let tick = Date.parse('2026-12-24T09:00:00Z');
  const now = () => new Date((tick += 1000)).toISOString();
  seed(store, now());
  const disk = new Map<string, Uint8Array>();
  const { turns, model } = curious();
  const app = createApp({ store, model: () => model, now, files: { write: (id, d) => void disk.set(id, d), read: (id) => disk.get(id) ?? null, remove: (id) => void disk.delete(id) }, ...extra });
  const owner = async (method: string, path: string, body?: unknown) => { const r = await app.handle({ method, path: `/api/owner/${path}`, body, owner: true }); return { status: r.status, body: r.body as any }; };
  const visit = async () => {
    const r = (await app.handle({ method: 'POST', path: '/api/chat', body: { door: 'main' }, owner: false })).body as any;
    const post = async (what: string, body: unknown = {}) => (await app.handle({ method: 'POST', path: `/api/chat/${r.conversation.id}/${what}`, body, owner: false, token: r.token })).body as VisitorConversation & { error?: string };
    return { id: r.conversation.id as string, token: r.token as string, post };
  };
  return { store, app, owner, visit, disk, turns };
};

test('a bot asks before it sees the screen, and the shared picture stays with the chat', async () => {
  const { owner, visit, turns, disk } = setup();
  const v = await visit();
  const asked = await v.post('message', { text: 'Where do I pay?', page: page(SHOT) });
  assert.equal(turns[0].saw, STOP, 'a picture that nobody agreed to is dropped');
  const q = asked.messages.at(-1)!;
  assert.deepEqual([q.text, q.look], ['May I look at your screen?', { state: 'asking', by: 'bot' }]);
  assert.equal(disk.size, 0);
  const said = await v.post('look', { messageId: q.id, yes: true, page: page(SHOT) });
  assert.match(JSON.stringify(turns[1].saw), /data:image\/jpeg/);
  assert.match(turns[1].asked, /agreed to share a picture/);
  const shared = said.messages.find((m) => m.shared)!;
  assert.equal(shared.files![0].name, 'screen.jpg');
  assert.equal(said.messages.at(-1)!.text, 'The blue button on the right.');
  assert.equal(said.messages.find((m) => m.id === q.id)!.look!.state, 'yes');
  const chat = (await owner('GET', `conversations/${v.id}`)).body;
  assert.equal(chat.consents.length, 1);
  assert.deepEqual([chat.consents[0].what, chat.consents[0].answer, chat.consents[0].page, chat.consents[0].fileId], ['screen', 'yes', '/orders', shared.files![0].id]);
  assert.ok(chat.consents[0].by, 'which bot asked');
  assert.match((await v.post('look', { messageId: q.id, yes: true, page: page(SHOT) })).error!, /not here/, 'one answer to one question');
  // The yes was for that one picture.
  assert.equal((await v.post('message', { text: 'And now?', page: page(SHOT) })).messages.at(-1)!.look!.state, 'asking');
});

test('after a no the bot goes on without it, and does not ask again', async () => {
  const { owner, visit, turns, disk } = setup();
  const v = await visit();
  const q = (await v.post('message', { text: 'Where do I pay?', page: page() })).messages.at(-1)!;
  const said = await v.post('look', { messageId: q.id, yes: false, page: page(SHOT) });
  assert.ok(!turns[1].tools.includes('look_at_page'));
  assert.equal(said.messages.at(-1)!.text, 'The blue button on the right.');
  assert.equal(disk.size, 0, 'the picture that came with a no is not kept');
  await v.post('message', { text: 'And where do I cancel?', page: page() });
  assert.ok(!turns[2].tools.includes('look_at_page'));
  assert.deepEqual((await owner('GET', `conversations/${v.id}`)).body.consents.map((c: any) => c.answer), ['no']);
  // A person of the team can still ask.
  await owner('POST', `conversations/${v.id}/see`);
  const again = (await v.post('look', { yes: true, page: page(SHOT) }));
  assert.equal(again.messages.at(-1)!.shared, true);
  assert.equal(turns.length, 3, 'the bot stays out of it');
  const all = (await owner('GET', `conversations/${v.id}`)).body.consents;
  assert.deepEqual(all.map((c: any) => c.answer), ['yes', 'no']);
  assert.ok(all[0].by && all[0].by !== all[1].by, 'the person who asked is named');
});

test('a yes for the whole chat can be taken back', async () => {
  const { owner, visit } = setup();
  const v = await visit();
  await v.post('message', { text: 'Where do I pay?', page: page() });
  assert.equal((await v.post('look', { yes: true, always: true, page: page(SHOT) })).always, true);
  assert.equal((await v.post('look', { stop: true })).always, undefined);
  await v.post('look', { stop: true });
  assert.deepEqual((await owner('GET', `conversations/${v.id}`)).body.consents.map((c: any) => c.answer), ['stopped', 'always'], 'the newest first, and each once');
});

test('a question that was passed over is gone, and a stopped picture changes nothing', async () => {
  let bad = false;
  const { owner, visit, disk } = setup({ scanner: { scan: async () => ({ clean: !bad, ...(bad && { found: 'Test' }) }), about: async () => 'ClamAV 1.4' } });
  const v = await visit();
  const q = (await v.post('message', { text: 'Where do I pay?', page: page() })).messages.at(-1)!;
  bad = true;
  assert.ok((await v.post('look', { yes: true, page: page(SHOT) })).error);
  assert.equal(disk.size, 0);
  const chat = (await owner('GET', `conversations/${v.id}`)).body;
  assert.equal(chat.consents.length, 0);
  assert.equal(chat.messages.at(-1).look.state, 'asking', 'they can try again');
  const next = await v.post('message', { text: 'Never mind', page: page() });
  assert.equal(next.messages.find((m) => m.id === q.id)!.look, undefined);
});

test('two answers at once make one picture', async () => {
  const { owner, visit, disk } = setup();
  const v = await visit();
  await v.post('message', { text: 'Where do I pay?', page: page() });
  const both = await Promise.all([v.post('look', { yes: true, page: page(SHOT) }), v.post('look', { yes: true, page: page(SHOT) })]);
  assert.equal(both.filter((r) => r.error).length, 1);
  assert.equal(disk.size, 1);
  assert.equal((await owner('GET', `conversations/${v.id}`)).body.consents.length, 1);
});

test('without the owner’s switch no bot asks', async () => {
  const { owner, visit, turns } = setup();
  const { settings } = (await owner('GET', 'state')).body;
  assert.equal((await owner('PUT', 'settings', { ...settings, eyes: false })).status, 200);
  const v = await visit();
  await v.post('message', { text: 'Where do I pay?', page: page(SHOT) });
  assert.ok(!turns[0].tools.includes('look_at_page'));
});

test('a browser that cannot draw the page is not asked again and again', async () => {
  const { visit, turns, owner } = setup();
  const v = await visit();
  await v.post('message', { text: 'Where do I pay?', page: page() });
  const said = await v.post('look', { yes: true, page: page() });
  assert.match(turns[1].asked, /could not draw it/);
  assert.ok(!turns[1].tools.includes('look_at_page'));
  assert.equal(said.messages.at(-1)!.from, 'bot');
  assert.equal((await owner('GET', `conversations/${v.id}`)).body.consents[0].fileId, undefined);
});

test('screenshots that visitors send are on the record, and a deleted chat leaves no name', async () => {
  const { app, owner, visit, disk } = setup();
  const v = await visit();
  const up = (await app.file({ method: 'POST', path: `/api/chat/${v.id}/file`, owner: false, token: v.token, name: 'screenshot.jpg', data: new Uint8Array(Buffer.from(SHOT.split(',')[1], 'base64')) })) as any;
  await v.post('message', { text: 'Look at this', files: [up.body.id], page: page() });
  assert.equal((await owner('GET', `conversations/${v.id}`)).body.consents[0].what, 'screenshot');
  assert.equal((await owner('GET', 'safety')).body.consented, 1);
  await owner('DELETE', `conversations/${v.id}`);
  assert.equal(disk.size, 0);
  const [left] = (await owner('GET', 'consents')).body.consents;
  assert.deepEqual([left.what, left.answer, left.visitor, left.conversationId, left.page, left.fileId], ['screenshot', 'yes', '', '', '', undefined]);
  assert.equal((await app.handle({ method: 'GET', path: '/api/owner/consents', owner: false })).status, 401);
});
