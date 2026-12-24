// The owner's own file check and own storage, each against a small server that behaves like the real thing.
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chatColor } from '../src/core/brand.ts';
import { readBucket, readGuard, readVerdict, regionOf } from '../src/core/keep.ts';
import { DEFAULT_SETTINGS } from '../src/core/api.ts';
import { signed } from '../src/server/bucket.ts';
import { openWorkspace } from '../src/server/workspace.ts';

const PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC', 'base64'));
const PDF = new Uint8Array(Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer << /Root 1 0 R >>\n%%EOF'));
const KEY = { keyId: 'AKIDEXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY' };

const serve = async (answer: (req: IncomingMessage, body: Buffer, res: ServerResponse) => void) => {
  const s = createServer(async (req, res) => { const all: Buffer[] = []; for await (const d of req) all.push(d as Buffer); answer(req, Buffer.concat(all), res); }).listen(0, '127.0.0.1');
  await new Promise((ok) => s.once('listening', ok));
  return { at: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, stop: () => new Promise((ok) => { s.closeAllConnections(); s.close(ok); }) };
};
const setup = (plans = true) => {
  const dir = mkdtempSync(join(tmpdir(), 'supportium-keep-'));
  const { app, store } = openWorkspace(dir, { plans });
  app.begin({ example: true });
  const owner = async (method: string, path: string, body?: unknown) => (await app.handle({ method, path: `/api/owner/${path}`, body, owner: true })).body as any;
  const visit = async () => {
    const r = (await app.handle({ method: 'POST', path: '/api/chat', body: { door: 'main' }, owner: false })).body as any;
    const at = `/api/chat/${r.conversation.id}`;
    return {
      id: r.conversation.id as string,
      put: async (name: string, data: Uint8Array) => (await app.file({ method: 'POST', path: `${at}/file`, token: r.token, owner: false, name, data })) as any,
      open: async (id: string) => (await app.file({ method: 'GET', path: `${at}/file/${id}`, token: r.token, owner: false })) as any,
      say: (text: string, files: string[]) => app.handle({ method: 'POST', path: `${at}/message`, body: { text, files }, token: r.token, owner: false }),
    };
  };
  return { app, store, owner, visit, stop: () => { store.db.close(); rmSync(dir, { recursive: true, force: true }); } };
};

test('answers of a file check are read strictly', () => {
  assert.deepEqual(readVerdict({ clean: true }), { clean: true });
  assert.deepEqual(readVerdict({ clean: false, found: ' Bad\nthing ' }), { clean: false, found: 'Bad thing' });
  assert.deepEqual(readVerdict({ CleanResult: false, FoundViruses: [{ VirusName: 'Eicar' }] }), { clean: false, found: 'Eicar' });
  assert.deepEqual(readVerdict({ status: 'infected', finding: 'Eicar' }), { clean: false, found: 'Eicar' });
  for (const odd of [null, 'true', {}, { clean: 'true' }, { clean: 1 }, { status: 'no' }, []]) assert.throws(() => readVerdict(odd), /no "clean"/);
  assert.throws(() => readGuard({ url: 'ftp://x.example' }), /https/);
  assert.throws(() => readGuard({ url: 'https://x.example', header: 'Host' }), /header/);
});

test('an address of a storage says its region and its bucket', () => {
  assert.deepEqual(['https://s3.eu-west-1.amazonaws.com', 'https://abc.r2.cloudflarestorage.com', 'https://s3.us-west-004.backblazeb2.com', 'https://fra1.digitaloceanspaces.com', 'http://minio:9000'].map(regionOf), ['eu-west-1', 'auto', 'us-west-004', 'fra1', 'us-east-1']);
  const b = readBucket({ endpoint: 'https://abc.r2.cloudflarestorage.com/photos/', keyId: 'k', folder: '/chat/files/' });
  assert.deepEqual([b.endpoint, b.bucket, b.region, b.folder], ['https://abc.r2.cloudflarestorage.com', 'photos', 'auto', 'chat/files/']);
  for (const bad of [{ bucket: '../x' }, { folder: 'a/../b' }, { region: 'a b' }]) assert.throws(() => readBucket({ endpoint: 'https://s3.example', bucket: 'photos', keyId: 'k', ...bad }));
});

test('the signature is the one Amazon’s own library makes', () => {
  // Made with botocore for the same request.
  const { headers } = signed({ name: '', endpoint: 'https://storage.example:9000', region: 'eu-west-1', bucket: 'my-bucket', folder: 'supportium/', keyId: KEY.keyId }, KEY.secret, 'PUT', 'fil_abc123def', 'hello', new Date('2027-01-01T10:00:00Z'));
  assert.match(headers.authorization, /Signature=f0f6456ad4bdf68a4e5a3fe1d072d6ad593bfc7a4c57920058a321806e3720ba$/);
});

test('every file goes through the owner’s own check, and none when it is silent', async () => {
  const seen: { key?: string; type?: string; name: string; body: string }[] = [];
  let mode = 'good';
  const api = await serve((req, body, res) => {
    const text = body.toString('latin1');
    seen.push({ key: req.headers.authorization, type: req.headers['content-type'], name: String(req.headers['x-file-name']), body: text });
    if (req.headers.authorization !== 'Bearer right') return res.writeHead(401).end('{}');
    if (mode === 'down') return res.writeHead(500).end('oops');
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(text.includes('EICAR') || mode === 'strict' ? { clean: false, found: 'Test thing' } : { clean: true }));
  });
  const { owner, visit, store, stop } = setup();
  try {
    assert.equal((await owner('GET', 'safety')).takes.documents, false);
    assert.match((await owner('PUT', 'guard', { name: 'My check', url: `${api.at}/scan`, key: 'wrong' })).error, /refused the key/);
    assert.equal(store.get('settings', 'settings')!.guard, undefined, 'nothing is saved when it does not work');
    const on = await owner('PUT', 'guard', { name: 'My check', url: `${api.at}/scan`, key: 'right' });
    assert.deepEqual([on.hasKey, on.viruses], [true, true]);
    assert.doesNotMatch(JSON.stringify(await owner('GET', 'state')), /"right"/, 'the key is never shown again');
    assert.doesNotMatch(JSON.stringify(store.db.prepare('SELECT * FROM vault').all()), /right/);
    const v = await visit();
    assert.equal((await v.put('bill.pdf', PDF)).status, 200, 'a check that knows viruses opens the way for documents');
    assert.deepEqual([seen.at(-1)!.name, seen.at(-1)!.type], ['bill.pdf', 'application/pdf']);
    mode = 'strict';
    const no = await v.put('photo.png', PNG);
    assert.equal(no.status, 422);
    assert.doesNotMatch(no.body.error, /Test thing/, 'the visitor hears that it was stopped, not why');
    assert.match((await owner('GET', 'safety')).stopped[0].why, /My check stopped it: Test thing/);
    mode = 'down';
    assert.equal((await v.put('photo.png', PNG)).status, 503);
    assert.match((await owner('GET', 'safety')).trouble.guard, /500/);
    const calls = seen.length;
    assert.match((await owner('PUT', 'guard', { url: 'http://127.0.0.1:9/scan' })).error, /Paste the key/, 'a saved key never follows a new address');
    assert.equal(seen.length, calls);
    await owner('DELETE', 'guard');
    assert.equal((await v.put('photo.png', PNG)).status, 200);
    assert.equal(store.secret('guard'), undefined);
  } finally { stop(); await api.stop(); }
});

test('a check can also take the file in a form, and an image check leaves documents off', async () => {
  let got = '';
  const api = await serve((req, body, res) => { got = `${req.headers.apikey} ${body.toString('latin1')}`; res.end('{"CleanResult":true,"FoundViruses":null}'); });
  const { owner, visit, stop } = setup();
  try {
    const on = await owner('PUT', 'guard', { url: api.at, key: 'k1', header: 'Apikey', send: 'form', field: 'inputFile' });
    assert.equal(on.viruses, false, 'it let the test virus through');
    assert.match(got, /^k1 [\s\S]*name="inputFile"; filename="supportium-test\.txt"/);
    const v = await visit();
    assert.equal((await v.put('a.png', PNG)).status, 200);
    assert.equal((await v.put('bill.pdf', PDF)).status, 422);
  } finally { stop(); await api.stop(); }
});

test('files go to the owner’s own storage encrypted, come back, move both ways, and go with their chat', async () => {
  const held = new Map<string, Buffer>();
  let down = false;
  const s3 = await serve((req, body, res) => {
    if (down) return res.writeHead(503).end();
    const [, bucket, ...rest] = req.url!.split('/');
    const stamp = String(req.headers['x-amz-date']);
    const when = new Date(stamp.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z'));
    const want = signed({ name: '', endpoint: `http://${req.headers.host}`, region: 'us-east-1', bucket, folder: '', keyId: KEY.keyId }, KEY.secret, req.method!, rest.join('/'), body, when).headers.authorization;
    if (req.headers.authorization !== want) return res.writeHead(403).end('<Error><Code>SignatureDoesNotMatch</Code></Error>');
    if (bucket !== 'photos') return res.writeHead(404).end('<Error><Code>NoSuchBucket</Code></Error>');
    const name = rest.join('/');
    if (req.method === 'PUT') held.set(name, body);
    if (req.method === 'GET') return held.has(name) ? res.end(held.get(name)) : res.writeHead(404).end('<Error><Code>NoSuchKey</Code></Error>');
    if (req.method === 'DELETE') held.delete(name);
    res.end();
  });
  const { owner, visit, store, stop } = setup();
  const where = { name: 'MinIO', endpoint: s3.at, folder: 'supportium', bucket: 'photos', keyId: KEY.keyId };
  try {
    const v = await visit();
    const old = (await v.put('old.png', PNG)).body.id;
    assert.match((await owner('PUT', 'bucket', { ...where, secret: 'nope' })).error, /secret does not belong/);
    assert.match((await owner('PUT', 'bucket', { ...where, bucket: 'other', secret: KEY.secret })).error, /no bucket named other/);
    assert.equal(store.get('settings', 'settings')!.bucket, undefined);
    assert.equal((await owner('PUT', 'bucket', { ...where, secret: KEY.secret })).region, 'us-east-1');
    assert.equal(held.size, 0, 'the test file is gone again');
    const up = await v.put('new.png', PNG);
    assert.deepEqual(Object.keys(up.body).includes('away'), false, 'the visitor learns nothing about where it lies');
    const id = up.body.id;
    assert.deepEqual([...held.keys()], [`supportium/${id}`]);
    assert.equal(held.get(`supportium/${id}`)!.includes('PNG'), false, 'it is encrypted before it leaves');
    assert.equal(Buffer.from((await v.open(id)).data).subarray(1, 4).toString(), 'PNG');
    assert.equal((await v.open(old)).status, 200, 'an older file still opens from here');
    assert.deepEqual((await owner('GET', 'safety')).kept.away, 1);
    assert.deepEqual(await owner('POST', 'bucket/move', {}), { left: 0 });
    assert.equal(held.size, 2);
    assert.equal((await v.open(old)).status, 200);
    assert.match((await owner('DELETE', 'bucket')).error, /2 files are in MinIO/);
    assert.match((await owner('PUT', 'bucket', { ...where, folder: 'else' })).error, /Bring them back/);
    // When the storage does not answer, a new file waits here, and nothing is lost.
    down = true;
    const kept = await v.put('later.png', PNG);
    assert.equal(kept.status, 200);
    assert.equal((await v.open(kept.body.id)).status, 200);
    assert.equal((await v.open(id)).status, 503);
    assert.match((await owner('GET', 'safety')).trouble.bucket, /503/);
    down = false;
    assert.deepEqual(await owner('POST', 'bucket/move', { home: true }), { left: 0 });
    assert.equal(held.size, 0);
    assert.equal((await v.open(id)).status, 200);
    await owner('POST', 'bucket/move', {});
    assert.equal(held.size, 3);
    await owner('DELETE', `conversations/${v.id}`);
    for (let i = 0; i < 50 && (held.size || store.list('files').length); i++) await new Promise((ok) => setTimeout(ok, 20));
    assert.equal(held.size, 0, 'the files go with the chat');
    assert.deepEqual(store.list('files'), []);
    assert.deepEqual(await owner('DELETE', 'bucket'), {});
    assert.equal(store.secret('bucket'), undefined);
  } finally { stop(); await s3.stop(); }
});

test('the hosted version reaches no private address', async () => {
  const { owner, stop } = setup(false);
  try {
    assert.match((await owner('PUT', 'guard', { url: 'http://127.0.0.1:1/' })).error, /https/);
    assert.match((await owner('PUT', 'guard', { url: 'https://127.0.0.1:1/' })).error, /private network/);
    assert.match((await owner('PUT', 'bucket', { endpoint: 'https://169.254.169.254', bucket: 'photos', keyId: 'k', secret: 's' })).error, /private network/);
  } finally { stop(); }
});

test('the chat wears the brand’s colour, whichever bot opens it', async () => {
  const { app, store, owner, stop } = setup();
  try {
    const door = async () => (await app.handle({ method: 'GET', path: '/api/door/main', owner: false })).body as any;
    const bot = store.list('bots').find((b) => b.id === (store.get('settings', 'settings')!.mainId ?? ''))!;
    assert.equal(chatColor(DEFAULT_SETTINGS, { color: '#123456' }), '#123456', 'without a brand it is the bot’s own');
    await owner('PUT', 'brand', { company: 'Nouka', color: '#6b4fd8' });
    const d = await door();
    assert.equal(d.color, '#6b4fd8');
    if (bot) assert.equal(d.bots[0].color, bot.color, 'the bot’s face stays its own');
  } finally { stop(); }
});
