// Hearing about a newer Supportium.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createApp, type Host, type Notice } from '../src/core/api.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';
import { ahead, newer, readReleases } from '../src/core/update.ts';
import { findReleases } from '../src/server/web.ts';

const out = (tag: string, more: object = {}) => ({ tag_name: tag, name: `Supportium ${tag}`, draft: false, prerelease: false, html_url: `https://github.com/Knownassa/supportium/releases/tag/${tag}`, published_at: '2027-01-02T10:00:00Z', body: '', ...more });

test('versions are compared by number, and only real ones count', () => {
  assert.deepEqual([newer('1.10.0', '1.9.9'), newer('1.8.0', '1.8.0'), newer('1.7.9', '1.8.0'), newer('2.0.0', '1.99.99')], [true, false, false, true]);
  const list = readReleases([out('1.2.0'), out('v1.10.0'), out('v1.9.0'), out('v2.0.0', { draft: true }), out('v2.0.0', { prerelease: true }), out('v3.0.0-beta'), out('latest'), null, { tag_name: 'v9.9.9' }]);
  assert.deepEqual(list.map((r) => r.version), ['1.10.0', '1.9.0', '1.2.0']);
  for (const odd of [null, {}, 'x', { message: 'Not Found' }]) assert.deepEqual(readReleases(odd), []);
});

test('notes come out as plain words, and a link only leads to the release', () => {
  const [r] = readReleases([out('v1.8.0', { name: '**Supportium** 1.8', body: '# New\n\n- **Files** open [here](https://x.example)\n* <img src=x onerror=1>Safe `now`\n  - deeper\ntext\n### Security\n- A hole is closed', html_url: 'https://evil.example/releases/tag/v1.8.0' })]);
  assert.deepEqual([r.name, r.url, r.notes, r.safety], ['Supportium 1.8', '', ['Files open here', 'Safe now', 'A hole is closed'], true]);
  const between = readReleases([out('v1.9.0'), out('v1.8.0', { body: '## Security\n- Fixed' }), out('v1.7.0')]);
  assert.deepEqual([ahead(between, '1.7.0')!.version, ahead(between, '1.7.0')!.safety, ahead(between, '1.8.0')!.safety, ahead(between, '1.9.0')], ['1.9.0', true, undefined, null]);
});

const setup = (update: Host['update']) => {
  const store = new MemoryStore();
  seed(store, new Date().toISOString());
  let now = Date.parse('2027-01-01T10:00:00Z');
  const sent: Notice[] = [];
  const app = createApp({ store, model: () => null, now: () => new Date(now).toISOString(), notify: async (n) => void sent.push(n), update });
  const owner = async (method: string, path: string, body?: unknown) => (await app.handle({ method, path: `/api/owner/${path}`, body, owner: true })).body as any;
  return { store, app, owner, sent, later: (hours: number) => { now += hours * 3600e3; } };
};

test('the owner hears about a newer version once, and can put it aside', async () => {
  let asked = 0;
  let list = [out('v1.7.0')];
  const { store, app, owner, sent, later } = setup({ current: '1.7.0', releases: async () => { asked++; return readReleases(list); } });
  store.put('settings', { ...store.get('settings', 'settings')!, notify: { on: true, link: '' } });
  await app.update();
  await app.update();
  assert.equal(asked, 1, 'once a day');
  assert.equal((await owner('GET', 'state')).version.next, null);
  list = [out('v1.8.0', { body: '- Files open here' }), ...list];
  later(24);
  await app.update();
  const { version } = await owner('GET', 'state');
  assert.deepEqual([version.next.version, version.next.notes, version.hidden, version.on], ['1.8.0', ['Files open here'], false, true]);
  later(24);
  await app.update();
  assert.deepEqual(sent.map((n) => n.text), ['Supportium v1.8.0 is out. You have 1.7.0.\nhttps://github.com/Knownassa/supportium/releases/tag/v1.8.0'], 'one notice for each version');
  assert.equal((await owner('POST', 'updates/hide')).hidden, true);
  list = [out('v1.9.0'), ...list];
  assert.deepEqual([(await owner('POST', 'updates/look')).next.version, (await owner('GET', 'state')).version.hidden], ['1.9.0', false], 'the one after it is news again');
  await owner('PUT', 'updates', { on: false });
  const before = asked;
  later(48);
  await app.update();
  assert.equal(asked, before, 'switched off, it asks nobody');
  // Saving the other settings keeps all of this.
  await owner('PUT', 'settings', { ...(await owner('GET', 'state')).settings });
  assert.equal((await owner('GET', 'state')).version.on, false);
});

test('after the update the notice is gone, and where someone else updates there is none', async () => {
  const releases = async () => readReleases([out('v1.8.0')]);
  const { store, app, owner } = setup({ current: '1.7.0', releases });
  await app.update();
  const then = createApp({ store, model: () => null, update: { current: '1.8.0', releases } });
  assert.equal(((await then.handle({ method: 'GET', path: '/api/owner/state', owner: true })).body as any).version.next, null);
  assert.equal((await owner('GET', 'state')).version.next.version, '1.8.0');
  const off = setup(undefined);
  await off.app.update();
  assert.equal((await off.owner('GET', 'state')).version, null);
  assert.match((await off.owner('POST', 'updates/look')).error, /looked after/);
});

test('the question to GitHub gives nothing away, and an error is said in plain words', async () => {
  let seen = {} as Record<string, unknown>;
  let status = 200;
  const s = createServer((req, res) => { seen = { url: req.url, ...req.headers }; res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify([out('v1.8.0')])); }).listen(0, '127.0.0.1');
  await new Promise((ok) => s.once('listening', ok));
  const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}/releases`;
  assert.equal((await findReleases(at))[0].version, '1.8.0');
  assert.deepEqual([seen.url, seen['user-agent']], ['/releases', 'Supportium']);
  assert.doesNotMatch(JSON.stringify(seen), /1\.\d\.\d"|cookie|referer|authorization/);
  status = 403;
  await assert.rejects(findReleases(at), /in an hour/);
  s.closeAllConnections();
  await new Promise((ok) => s.close(ok));
  await assert.rejects(findReleases(at), /did not answer/);
});
