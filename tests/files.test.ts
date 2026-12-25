// Files in chats: what is let through, what is stopped, and who can open them.
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateRawSync, deflateSync } from 'node:zlib';
import { createApp, type FileRequest, type Host, type VisitorConversation } from '../src/core/api.ts';
import { checkFile, cleanName, MAX_FILE } from '../src/core/files.ts';
import type { Model } from '../src/core/model.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';
import { readCsv, readOffice } from '../src/core/office.ts';
import { sumOf } from '../src/core/sum.ts';
import type { Attached } from '../src/core/types.ts';
import { openFiles } from '../src/server/files.ts';
import { openScanner } from '../src/server/scan.ts';
import { openVault } from '../src/server/vault.ts';

const from64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64'));
const bytes = (s: string) => new Uint8Array(Buffer.from(s, 'utf8'));
// Tiny, but real: a photo from a phone on its side, a picture, and two recordings.
const JPG = from64('/9j/4AAQSkZJRgABAQAAAQABAAD/4QA6RXhpZgAATU0AKgAAAAgAAgEPAAIAAAAMAAAAJgESAAMAAAABAAYAAAAAAABTZWNyZXRQaG9uZQD//gAOaGlkZGVuIHdvcmRz/9sAQwAbEhQXFBEbFxYXHhwbIChCKyglJShROj0wQmBVZWRfVV1baniZgWpxkHNbXYW1hpCeo6utq2eAvMm6pseZqKuk/9sAQwEcHh4oIyhOKytOpG5dbqSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSk/8AAEQgADAAQAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/aAAwDAQACEQMRAD8AZRRRXEeif//Z');
const WEBP = from64('UklGRnwAAABXRUJQVlA4WAoAAAAIAAAADwAACwAAVlA4ICQAAACwAQCdASoQAAwAB0CWJaACdLoABKoAAP5vHlY+pzvUjDFzIABFWElGMgAAAE1NACoAAAAIAAIBDwACAAAADAAAACYBEgADAAAAAQAGAAAAAAAAU2VjcmV0UGhvbmUA');
const WEBM = from64('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwEAAAAAAAKvEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggFCTbuMU6uEHFO7a1OsggKZ7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsirXsYMPQkBNgI1MYXZmNjAuMTYuMTAwV0GNTGF2ZjYwLjE2LjEwMESJiEBjwAAAAAAAFlSua+WuAQAAAAAAAFzXgQFzxYj/PN5v67mEuZyBACK1nIN1bmSIgQCGhkFfT1BVU1aqg2MuoFa7hATEtACDgQLhkZ+BAbWIQOdwAAAAAABiZIEQY6KTT3B1c0hlYWQBATgBgLsAAAAAABJUw2f9c3OgY8CAZ8iaRaOHRU5DT0RFUkSHjUxhdmY2MC4xNi4xMDBzc9djwItjxYj/PN5v67mEuWfIokWjh0VOQ09ERVJEh5VMYXZjNjAuMzEuMTAyIGxpYm9wdXNnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAwLjE1ODAwMDAwMAAfQ7Z1QM/ngQCjm4EAAIAIguI0RUVYmrfgiUNkSggw4yMgEAlOzqOZgQAVgAijQR5+wPen8+BNO6Er9ZuRrzd3HqOUgQApgAidX7B3Mqpm9oObOlSo7yCjl4EAPYAInV+wdy9HiR+Yo/lF0oj5Arewo5SBAFGACJ1fsHcyql5SunzONAL1UKOWgQBlgAidc6A96uaZjPUQ/iMp5qHAYKOVgQB5gAidX7B3Mqpb8LwPHYPyn0eAoJ6hloEAjQAIna6gmC1S003t2kgFKmIjFPZ1ooM1Z+AcU7trkbuPs4EAt4r3gQHxggHE8IED');
const M4A = from64('AAAAHGZ0eXBNNEEgAAACAE00QSBpc29taXNvMgAAAAhmcmVlAAABXG1kYXTeAgBMYXZjNjAuMzEuMTAyAAKglxXK59Z7da4ucSS1wsfT6fS+/fVVVs+U0xcePH5fKbLFx48eOXLli48eMURESEVRRFwBOIzayNolbJWyVc/z11x/9a/frjX/Hj+fPGv7+/8+eNBv9bR0RjELoEywhZ+QNxZRxGv5DX8vkB9KITYS7/CFWGCComTxc88X0nVxi+nOxy8Q1FFFBuABOuuK7xz3+z9/b4tw4aXqruB3P7503Zsxs/uQyfAGf3AyfBhn94R8fBh7+5D4+DD39y4BOkuS7e89f2/8tXr2cNVxV3pYAAAAAMFAAAAGGB4efXAAMPGHu4gAU9oe7wABhx4e24gAYcP4ATiNsspbI2iVDPH7+eL/17/XzrX/G/i70JKvtPLQI50Y63yWyVmBiswMVymcGZbnZsC67hfVUIxh6kP5H8h/L1Gw66zlFF8p+AEYgbRwAAADE21vb3YAAABsbXZoZAAAAAAAAAAAAAAAAAAAA+gAAABkAAEAAAEAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAI9dHJhawAAAFx0a2hkAAAAAwAAAAAAAAAAAAAAAQAAAAAAAABkAAAAAAAAAAAAAAABAQAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAJGVkdHMAAAAcZWxzdAAAAAAAAAABAAAAZAAABAAAAQAAAAABtW1kaWEAAAAgbWRoZAAAAAAAAAAAAAAAAAAArEQAABU6VcQAAAAAAC1oZGxyAAAAAAAAAABzb3VuAAAAAAAAAAAAAAAAU291bmRIYW5kbGVyAAAAAWBtaW5mAAAAEHNtaGQAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAASRzdGJsAAAAanN0c2QAAAAAAAAAAQAAAFptcDRhAAAAAAAAAAEAAAAAAAAAAAABABAAAAAArEQAAAAAADZlc2RzAAAAAAOAgIAlAAEABICAgBdAFQAAAAAAVjoAAFY6BYCAgAUSCFblAAaAgIABAgAAACBzdHRzAAAAAAAAAAIAAAAFAAAEAAAAAAEAAAE6AAAAHHN0c2MAAAAAAAAAAQAAAAEAAAAGAAAAAQAAACxzdHN6AAAAAAAAAAAAAAAGAAAARQAAAFcAAAAzAAAANwAAAEkAAAAFAAAAFHN0Y28AAAAAAAAAAQAAACwAAAAac2dwZAEAAAByb2xsAAAAAgAAAAH//wAAABxzYmdwAAAAAHJvbGwAAAABAAAABgAAAAEAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYwLjE2LjEwMA==');
const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$' + 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

const crcOf = (b: Uint8Array) => { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
const png = (note = '') => {
  const part = (name: string, d: Uint8Array) => { const b = Buffer.concat([Buffer.alloc(4), Buffer.from(name), d, Buffer.alloc(4)]); b.writeUInt32BE(d.length); b.writeUInt32BE(crcOf(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(2, 0); head.writeUInt32BE(1, 4); head[8] = 8; head[9] = 2;
  return new Uint8Array(Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), ...(note ? [part('tEXt', Buffer.from(note))] : []), part('IDAT', deflateSync(Buffer.from([0, 9, 9, 9, 8, 8, 8]))), part('IEND', Buffer.alloc(0))]));
};
/** A packed folder. size can lie about how much is inside. */
const zip = (files: Record<string, string>, size?: number) => {
  const body: Buffer[] = []; const list: Buffer[] = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text));
    const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50); head.writeUInt16LE(8, 8); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(size ?? text.length, 22); head.writeUInt16LE(name.length, 26);
    const row = Buffer.alloc(46); row.writeUInt32LE(0x02014b50); row.writeUInt16LE(8, 10); row.writeUInt32LE(data.length, 20); row.writeUInt32LE(size ?? text.length, 24); row.writeUInt16LE(name.length, 28); row.writeUInt32LE(at, 42);
    body.push(head, Buffer.from(name), data); list.push(row, Buffer.from(name));
    at += 30 + name.length + data.length;
  }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(Buffer.concat(list).length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...body, ...list, end]));
};
const word = (more: Record<string, string> = {}, size?: number) => zip({ '[Content_Types].xml': '<Types/>', 'word/document.xml': '<w:document/>', ...more }, size);
const link = (type: string) => `<Relationships><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="https://x.example/t" TargetMode="External"/></Relationships>`;
const pdf = (inside = '') => bytes(`%PDF-1.4\n1 0 obj\n<< /Type /Catalog ${inside} >>\nendobj\ntrailer << /Root 1 0 R >>\n%%EOF`);

test('good files go through under a clean name, without what a phone writes into them', async () => {
  const photo = await checkFile(JPG, 'IMG_1.JPG');
  assert.deepEqual([photo.kind, photo.type, photo.name, photo.width, photo.height], ['picture', 'image/jpeg', 'IMG_1.jpg', 16, 12]);
  const left = Buffer.from(photo.data).toString('latin1');
  assert.doesNotMatch(left, /SecretPhone|hidden words/);
  assert.match(left, /Exif\0\0MM/, 'it still knows which way is up');
  assert.doesNotMatch(Buffer.from((await checkFile(WEBP, 'a.webp')).data).toString('latin1'), /EXIF|SecretPhone/);
  const tail = await checkFile(new Uint8Array(Buffer.concat([png('Author\0Me'), Buffer.from('PK\x03\x04MZ hidden')])), 'a.png');
  assert.deepEqual(Buffer.from(tail.data), Buffer.from(png()), 'notes and anything behind the picture are gone');
  assert.equal((await checkFile(WEBM, 'voice.webm')).kind, 'voice');
  assert.equal((await checkFile(M4A, 'voice.m4a')).type, 'audio/mp4');
  assert.equal((await checkFile(pdf(), 'Invoice.pdf')).kind, 'document');
  assert.match((await checkFile(word({ 'word/_rels/document.xml.rels': link('hyperlink') }), 'a.docx')).type, /wordprocessingml/);
  assert.equal((await checkFile(bytes('বাংলা লেখা'), 'a.txt')).kind, 'text');
});

test('tricks are stopped, whatever the file calls itself', async () => {
  const packed = deflateSync(Buffer.from('5 0 << /S /JavaScript /JS (app.alert(1)) >>'));
  const objects = new Uint8Array(Buffer.concat([Buffer.from(`%PDF-1.5\n4 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ${packed.length} >>\nstream\n`), packed, Buffer.from('\nendstream\nendobj\n%%EOF')]));
  const bad: [string, Uint8Array][] = [
    ['program.png', bytes('MZ\x90\0\x03')], ['page.html', bytes('<b>hello</b>')], ['page.txt', bytes('<html><script>1</script>')], ['drawing.svg', bytes('<svg onload="x()"/>')], ['run.txt', bytes('#!/bin/sh\nrm x')],
    ['virus.txt', bytes(EICAR)], ['sheet.csv', bytes("a,b\n=cmd|'/c calc'!A0,1")],
    ['script.pdf', pdf('/OpenAction << /S /JavaScript /JS (x) >>')], ['coded.pdf', pdf('/OpenAction << /S /J#61vaScript /J#53 (x) >>')], ['packed.pdf', objects], ['starts.pdf', pdf('/A << /S /Launch >>')], ['holds.pdf', pdf('/EmbeddedFiles 1 0 R')], ['locked.pdf', pdf('/Encrypt 2 0 R')],
    ['macro.docx', word({ 'word/vbaProject.bin': 'x' })], ['object.docx', word({ 'word/embeddings/oleObject1.bin': 'x' })], ['fetches.docx', word({ 'word/_rels/settings.xml.rels': link('attachedTemplate') })], ['climbs.docx', word({ '../../x.xml': 'x' })], ['bomb.docx', word({}, 200_000_000)],
    ['files.zip', zip({ 'a.txt': 'x' })], ['broken.jpg', JPG.subarray(0, 60)], ['empty.png', new Uint8Array()],
  ];
  for (const [name, data] of bad) await assert.rejects(checkFile(data, name), (e: { status: number; message: string }) => e.status === 422 && !/undefined|TypeError/.test(e.message), name);
  await assert.rejects(checkFile(new Uint8Array(MAX_FILE + 1), 'a.png'), { status: 413 });
  assert.equal(cleanName('../../etc/pass\u202ewd.gpj.exe', 'png').includes('/'), false);
  assert.equal(cleanName('invoice.exe.pdf', 'pdf'), 'invoice-exe.pdf');
});

const setup = (extra: Partial<Host> = {}) => {
  const store = new MemoryStore();
  seed(store, new Date().toISOString());
  const disk = new Map<string, Uint8Array>();
  let now = Date.parse('2027-01-01T10:00:00Z');
  const app = createApp({ store, model: () => null, now: () => new Date(now).toISOString(), files: { write: (id, d) => void disk.set(id, d), read: (id) => disk.get(id) ?? null, remove: (id) => void disk.delete(id) }, ...extra });
  const owner = async (method: string, path: string, body?: unknown) => (await app.handle({ method, path: `/api/owner/${path}`, body, owner: true })).body as any;
  const file = async (path: string, more: Partial<FileRequest> = {}) => (await app.file({ method: more.data ? 'POST' : 'GET', path, owner: false, ...more })) as any;
  const visit = async () => {
    const r = (await app.handle({ method: 'POST', path: '/api/chat', body: { door: 'main' }, owner: false })).body as any;
    const at = `/api/chat/${r.conversation.id}`;
    const post = async (what: string, body: unknown = {}) => (await app.handle({ method: 'POST', path: `${at}/${what}`, body, owner: false, token: r.token })).body as VisitorConversation & { error?: string };
    const put = (name: string, data: Uint8Array, secs?: number) => file(`${at}/file`, { token: r.token, name, data, secs });
    return { id: r.conversation.id as string, token: r.token as string, at, post, put, open: (id: string) => file(`${at}/file/${id}`, { token: r.token }) };
  };
  return { store, app, owner, file, visit, disk, later: (days: number) => { now += days * 864e5; } };
};
const SAFE: Host['scanner'] = { scan: async () => ({ clean: true }), about: async () => 'ClamAV 1.4' };

test('a picture goes into a message, and only the two sides of that chat can open it', async () => {
  const { visit, file, owner, disk, store } = setup();
  const v = await visit();
  const other = await visit();
  const up = await v.put('shot.png', png());
  assert.equal(up.status, 200);
  const f = up.body as Attached;
  assert.deepEqual(Object.keys(f).sort(), ['height', 'id', 'kind', 'name', 'size', 'sum', 'type', 'width'], 'nothing about the inside of the server');
  assert.match((await other.post('message', { text: 'Mine', files: [f.id] })).error!, /not here/, 'another chat cannot use it');
  const said = await v.post('message', { text: '', files: [f.id] });
  assert.deepEqual(said.messages.find((m) => m.from === 'visitor')!.files!.map((x) => x.name), ['shot.png']);
  assert.match(said.messages.at(-1)!.text, /file|picture/i, 'without a model, the bot says what it can do');
  assert.match((await v.post('message', { text: 'Again', files: [f.id] })).error!, /not here/, 'a file goes on one message');
  const got = await v.open(f.id);
  assert.deepEqual([got.type, got.name], ['image/png', 'shot.png']);
  assert.equal((await other.open(f.id)).status, 404);
  assert.equal((await file(`${v.at}/file/${f.id}`)).status, 404, 'the token is needed');
  assert.equal((await file(`/api/owner/conversations/${v.id}/file/${f.id}`)).status, 401);
  assert.equal((await file(`/api/owner/conversations/${v.id}/file/${f.id}`, { owner: true })).status, 200);
  assert.equal((await file(`/api/owner/conversations/${other.id}/file/${f.id}`, { owner: true })).status, 404);
  assert.equal(store.list('suggestions').some((s) => !s.question), false, 'a picture alone is no question to learn');
  const mine = await file(`/api/owner/conversations/${v.id}/file`, { owner: true, name: 'answer.png', data: png() });
  assert.equal((await v.open(mine.body.id)).status, 404, 'not before it is sent');
  await owner('POST', `conversations/${v.id}/reply`, { text: 'Like this', files: [mine.body.id] });
  assert.equal((await v.open(mine.body.id)).status, 200);
  await owner('DELETE', `conversations/${v.id}`);
  assert.equal(disk.size, 0, 'the files go with the chat');
});

test('a scanner that finds something, or does not answer, stops every file', async () => {
  const states = { clean: async () => ({ clean: true }), found: async () => ({ clean: false, found: 'Test' }), down: async () => { throw new Error('refused'); } };
  let state: keyof typeof states = 'clean';
  const { visit, owner, disk } = setup({ scanner: { scan: () => states[state](), about: async () => 'ClamAV 1.4' } });
  const v = await visit();
  assert.equal((await v.put('a.pdf', pdf())).status, 200);
  state = 'found';
  assert.match((await v.put('Bad thing.png', png())).body.error, /virus/);
  state = 'down';
  assert.equal((await v.put('a.png', png())).status, 503);
  assert.equal(disk.size, 1);
  const { stopped, scanner } = await owner('GET', 'safety');
  assert.deepEqual([stopped.map((x: any) => x.name), scanner.ok], [['Bad thing.png'], true]);
});

test('documents need a scanner, and the owner can switch each kind off', async () => {
  const bare = setup();
  const v = await bare.visit();
  assert.match((await v.put('a.pdf', pdf())).body.error, /PDF and Office/);
  assert.equal((await bare.owner('GET', 'safety')).takes.documents, false);
  const { visit, owner } = setup({ scanner: SAFE });
  await owner('PUT', 'settings', { company: 'Nouka', files: { pictures: false, documents: true, voice: true } });
  const w = await visit();
  assert.match((await w.put('a.png', png())).body.error, /Pictures cannot/);
  assert.equal((await w.put('a.pdf', pdf())).status, 200);
});

test('files that nobody sends go away, and nobody can pile them up', async () => {
  const { visit, app, disk, later } = setup();
  const v = await visit();
  for (let i = 0; i < 10; i++) assert.equal((await v.put('a.png', png())).status, 200);
  const last = await v.put('a.png', png());
  assert.equal(last.status, 429);
  const first = [...disk.keys()][0];
  await v.post('drop', { id: first });
  assert.equal(disk.has(first), false);
  later(2);
  app.tidy();
  assert.equal(disk.size, 0);
});

test('a voice message is written down, and the bot answers it', async () => {
  const { visit } = setup({ hear: async () => 'How long does delivery take?' });
  const v = await visit();
  const up = await v.put('voice.webm', WEBM, 3.4);
  assert.deepEqual([up.body.secs, up.body.words], [3, 'How long does delivery take?']);
  assert.match((await v.post('message', { text: '', files: [up.body.id] })).messages.at(-1)!.text, /2 working days/);
});

test('a model is shown the picture only when it asks for it', async () => {
  const seen: string[] = [];
  const model: Model = { run: async ({ messages, tools }) => {
    seen.push(JSON.stringify(messages));
    const look = tools.find((t) => t.name === 'look_at_file')!;
    const got = await look.run({ number: 1 });
    seen.push(typeof got === 'string' ? got : JSON.stringify(got));
    await tools.find((t) => t.name === 'answer')!.run({ text: 'I see it.', based_on: 'general' });
    return '';
  } };
  const { visit } = setup({ model: () => model });
  const v = await visit();
  const up = await v.put('shot.png', png());
  const r = await v.post('message', { text: 'What is wrong here?', files: [up.body.id] });
  assert.equal(r.messages.at(-1)!.text, 'I see it.');
  assert.match(seen[0], /shot\.png/);
  assert.doesNotMatch(seen[0], /base64/);
  assert.match(seen[1], /image\/png/);
});

test('files are encrypted where they lie, and the scanner speaks to clamd', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'supportium-files-'));
  try {
    const files = openFiles(dir, openVault(dir));
    await files.write('fil_abcdef123', bytes('a secret photo'));
    assert.doesNotMatch(readFileSync(join(dir, 'files', readdirSync(join(dir, 'files'))[0])).toString('latin1'), /secret/);
    assert.equal(Buffer.from((await files.read('fil_abcdef123')) as Uint8Array).toString(), 'a secret photo');
    assert.throws(() => files.read('../vault'));
    files.remove('fil_abcdef123');
    assert.equal(await files.read('fil_abcdef123'), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // Stands in for ClamAV: it reads the parts the way clamd does.
  const clam = createServer((s) => {
    let got = Buffer.alloc(0);
    s.on('data', (d) => {
      got = Buffer.concat([got, d as Buffer]);
      if (got.toString().startsWith('zVERSION\0')) return s.end('ClamAV 1.4.3/27500/Thu Dec 24\0');
      let at = 10; let all = '';
      while (at + 4 <= got.length) {
        const n = got.readUInt32BE(at);
        if (!n) return s.end(all.includes('EICAR') ? 'stream: Eicar-Signature FOUND\0' : all.includes('LIMIT') ? 'INSTREAM size limit exceeded. ERROR\0' : 'stream: OK\0');
        if (at + 4 + n > got.length) return;
        all += got.subarray(at + 4, at + 4 + n).toString('latin1');
        at += 4 + n;
      }
    });
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => clam.once('listening', ok));
  const at = `127.0.0.1:${(clam.address() as AddressInfo).port}`;
  const scanner = openScanner(at, 2000);
  assert.equal(await scanner.about(), 'ClamAV 1.4.3');
  assert.deepEqual(await scanner.scan(new Uint8Array(200_000)), { clean: true });
  assert.deepEqual(await scanner.scan(bytes(EICAR)), { clean: false, found: 'Eicar-Signature' });
  await assert.rejects(scanner.scan(bytes('LIMIT')), /size limit/);
  await new Promise((ok) => clam.close(ok));
  await assert.rejects(scanner.scan(bytes('x')));
});

test('a file has a checksum, and stays closed once it is not the same any more', async () => {
  const { owner, visit, disk, store } = setup();
  const v = await visit();
  const { body: a } = await v.put('a.png', png('Author\0Me'));
  await v.post('message', { text: 'Look', files: [a.id] });
  assert.equal(a.sum, await sumOf(png()), 'the clean copy is what is kept, so that is what counts');
  assert.equal((await v.open(a.id)).sum, a.sum);
  assert.equal(a.was, undefined, 'the visitor hears nothing more');
  const about = await owner('GET', `conversations/${v.id}/about/${a.id}`);
  assert.deepEqual([about.sum, about.was, about.by, about.scanned, about.blocked], [a.sum, await sumOf(png('Author\0Me')), 'visitor', 'built-in', false]);
  // One from before checksums gets its first one when it is looked at.
  const { body: b } = await v.put('b.txt', bytes('Hello'));
  store.put('files', { ...store.get('files', b.id)!, sum: undefined });
  let all = await owner('POST', 'safety/verify', {});
  assert.deepEqual([all.done, all.first, all.bad.length, all.left], [2, 1, 0, 0]);
  assert.equal(store.get('files', b.id)!.sum, await sumOf(bytes('Hello')));
  // Someone swaps one on the server, and another is lost.
  disk.set(a.id, png('Author\0Someone else'));
  disk.delete(b.id);
  assert.equal((await v.open(a.id)).status, 409);
  all = await owner('POST', 'safety/verify', {});
  assert.deepEqual(all.bad.map((x: { name: string }) => x.name).sort(), ['a.png', 'b.txt']);
});

test('a blocked file cannot be sent again under any name, or opened, until the owner lets it in', async () => {
  const { app, owner, visit, store } = setup();
  const v = await visit();
  const { body: a } = await v.put('offer.txt', bytes('Buy now'));
  await v.post('message', { text: '', files: [a.id] });
  const { body: pic } = await v.put('a.png', png('Author\0Me'));
  await owner('POST', 'blocked', { file: a.id });
  await owner('POST', 'blocked', { file: pic.id });
  assert.equal((await v.open(a.id)).status, 403);
  const w = await visit();
  const no = await w.put('other name.txt', bytes('Buy now'));
  assert.deepEqual([no.status, no.body.error], [422, 'This file cannot be sent here.']);
  assert.equal((await w.put('b.png', png('Author\0Me'))).status, 422, 'the photo as it came is known');
  const { stopped } = await owner('GET', 'safety');
  assert.deepEqual([...new Set(stopped.map((x: { why: string }) => x.why))], ['You blocked this file.']);
  assert.ok(stopped.some((x: { sum: string }) => x.sum === a.sum), 'the owner sees which file it was');
  assert.match((await owner('POST', 'blocked', { sum: 'abc' })).error, /64 characters/);
  await owner('DELETE', `blocked/${a.sum}`);
  assert.equal((await v.open(a.id)).status, 200);
  assert.equal((await w.put('again.txt', bytes('Buy now'))).status, 200);
  // Someone on the team can read about a file, and leaves blocking to the owner.
  store.put('people', { ...store.list('people')[0], id: 'per_a', name: 'Ana', role: 'agent' } as never);
  const as = async (method: string, path: string, body?: unknown) => (await app.handle({ method, path: `/api/owner/${path}`, body, owner: false, agent: 'per_a' })).status;
  assert.equal(await as('GET', `conversations/${v.id}/about/${a.id}`), 200);
  assert.equal(await as('POST', 'blocked', { file: a.id }), 403);
  assert.equal(await as('POST', 'safety/verify', {}), 403);
});

test('the words of Word, Excel and PowerPoint files can be read here', async () => {
  const rel = (...to: [string, string][]) => `<Relationships>${to.map(([id, at]) => `<Relationship Id="${id}" Target="${at}"/>`).join('')}</Relationships>`;
  const read = async (files: Record<string, string>, name: string) => { const f = await checkFile(zip({ '[Content_Types].xml': '<Types/>', ...files }), name); return readOffice(f.data, f.type); };
  const p = (s: string, about = '') => `<w:p><w:pPr>${about}</w:pPr><w:r><w:t xml:space="preserve">${s}</w:t></w:r></w:p>`;
  const doc = await read({ 'word/document.xml': `<w:document><w:body>${p('Prices', '<w:pStyle w:val="Heading1"/>')}${p('Tea &amp; &lt;b&gt; চা')}${p('One', '<w:numPr><w:ilvl w:val="0"/></w:numPr>')}<w:p/><w:tbl><w:tr><w:tc>${p('a')}</w:tc><w:tc>${p('b')}${p('c')}</w:tc></w:tr></w:tbl>${p('End')}</w:body></w:document>` }, 'a.docx');
  assert.deepEqual(doc, { more: false, pieces: [{ t: 'head', v: 'Prices' }, { t: 'text', v: 'Tea & <b> চা' }, { t: 'item', v: 'One' }, { t: 'table', rows: [['a', 'b\nc']] }, { t: 'text', v: 'End' }] });
  const book = await read({
    'xl/workbook.xml': '<workbook><sheets><sheet name="Q&amp;A" sheetId="1" r:id="r2"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': rel(['r2', 'worksheets/sheet9.xml']),
    'xl/sharedStrings.xml': '<sst><si><t>Name</t></si><si/><si><r><t>Ra</t></r><r><t>him</t></r></si></sst>',
    'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="170" formatCode="0.00&quot;d&quot;"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="170"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet9.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>In</t></is></c></row><row r="2"/><row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3" s="1"><v>46380</v></c><c r="C3" s="2"><v>0.30000000000000004</v></c><c r="D3" t="b"><v>1</v></c></row></sheetData></worksheet>',
  }, 'a.xlsx');
  assert.deepEqual(book.pieces, [{ t: 'part', v: 'Q&A' }, { t: 'table', rows: [['Name', '', 'In'], ['Rahim', '2026-12-24', '0.3', 'Yes']] }]);
  const deck = await read({
    'ppt/presentation.xml': '<p:presentation><p:sldIdLst><p:sldId id="1" r:id="b"/><p:sldId id="2" r:id="a"/></p:sldIdLst></p:presentation>', 'ppt/_rels/presentation.xml.rels': rel(['a', 'slides/slide1.xml'], ['b', '/ppt/slides/slide2.xml']),
    'ppt/slides/slide1.xml': '<p:sld/>', 'ppt/slides/slide2.xml': '<p:sld><a:p><a:r><a:t>Hello</a:t></a:r></a:p><a:p><a:r><a:t>there</a:t></a:r></a:p></p:sld>',
  }, 'a.pptx');
  assert.deepEqual(deck.pieces, [{ t: 'part', v: 'Slide 1' }, { t: 'head', v: 'Hello' }, { t: 'text', v: 'there' }, { t: 'part', v: 'Slide 2' }, { t: 'text', v: 'No words on this slide.' }]);
  assert.deepEqual(readCsv('\ufeffname;note\r\nRahim;"a;b ""c""\nd"\r\n\r\nx;\r\n').rows, [['name', 'note'], ['Rahim', 'a;b "c"\nd'], ['x', '']]);
  assert.deepEqual([readCsv('a\n'.repeat(1001)).rows.length, readCsv('a\n'.repeat(1001)).more, readCsv('a\n'.repeat(1000)).more], [1000, true, false]);
});
