import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { createApp, type Host } from '../src/core/api.ts';
import { ModelError, STOP, type Model, type ModelRequest } from '../src/core/model.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';
import type { Settings } from '../src/core/types.ts';
import { openChatgpt } from '../src/server/chatgpt.ts';
import { behindShim, cleanEnv, cliModel, cliModels, cliState, findApp } from '../src/server/cli.ts';
import { openaiModels } from '../src/server/models.ts';
import { openWorkspace } from '../src/server/workspace.ts';

const dir = mkdtempSync(join(tmpdir(), 'supportium-models-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const ready = { found: true, signedIn: true, note: 'Signed in' };
const plans: Host['plans'] = { state: async () => ({ codex: ready, 'claude-code': ready, chatgpt: { ...ready, signedIn: false, note: 'Sign in to ChatGPT first.' } }), signIn: async () => 'https://auth.openai.com/x', signOut: async () => {} };

/** Every model answers with its own name, unless it is on the list of broken ones. */
const setup = (extra: Partial<Host> = {}, moves?: (name: string, r: ModelRequest) => Promise<unknown>) => {
  const store = new MemoryStore();
  seed(store, new Date().toISOString());
  const asked: string[] = [];
  const broken = new Set<string>();
  const app = createApp({
    store, plans, saveKey: () => {},
    model: (pick) => pick ? {
      async run(r) {
        asked.push(pick.model);
        if ((await moves?.(pick.model, r)) === STOP) return '';
        if (broken.has(pick.model)) throw new ModelError(`${pick.model} is down.`);
        const answer = r.tools.find((t) => t.name === 'answer');
        if (!answer) return `${pick.model} says so`;
        await answer.run({ text: `from ${pick.model}`, based_on: 'chat' });
        return '';
      },
    } : null,
    ...extra,
  });
  const raw = (method: string, path: string, body?: unknown, home?: string) => app.handle({ method, path: `/api/owner/${path}`, body, owner: true, home });
  const owner = async (method: string, path: string, body?: unknown, home?: string) => {
    const r = await raw(method, path, body, home);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return r.body as any;
  };
  const visit = async (door: string, text: string) => {
    const c = (await app.handle({ method: 'POST', path: '/api/chat', body: { door }, owner: false })).body as any;
    const r = (await app.handle({ method: 'POST', path: `/api/chat/${c.conversation.id}/message`, body: { text }, owner: false, token: c.token })).body as any;
    return r.messages.at(-1).text as string;
  };
  return { store, app, owner, raw, visit, asked, broken };
};
const connect = async (owner: ReturnType<typeof setup>['owner']) => (await owner('POST', 'connections', { kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', key: 'k' })).id as string;

test('someone’s own subscription answers them in the dashboard, and never a visitor', async () => {
  const { owner, raw, visit, asked, store } = setup();
  const on = await connect(owner);
  assert.equal((await owner('POST', 'connections', { kind: 'claude-code' })).id, 'claude-code');
  const mine = { on: 'claude-code', model: 'plan' };
  for (const body of [{ main: mine }, { main: { on, model: 'a' }, backup: mine }]) assert.equal((await raw('PUT', 'models', body)).status, 400);
  const bot = store.get('bots', 'bot_nila')!;
  assert.equal((await raw('PUT', 'bots/bot_nila', { ...bot, model: mine })).status, 400);
  await owner('PUT', 'models', { main: null, desk: mine });
  // Even with nothing else connected, a visitor gets the answer without AI.
  assert.doesNotMatch(await visit('bot_nila', 'How long does delivery take?'), /from plan/);
  assert.deepEqual(asked, []);
  // Settings that were changed by hand do not open it up either.
  const s = store.get('settings', 'settings')!;
  store.put('settings', { ...s, models: { ...s.models, main: mine, backup: mine } });
  await visit('bot_nila', 'How long does delivery take?');
  assert.deepEqual(asked, []);
  const { messages } = await owner('POST', 'desk/bot_nila/ask', { text: 'Hello there' });
  assert.equal(messages.at(-1).text, 'from plan');
  assert.equal((await owner('GET', 'state')).aiToday, 0, 'a subscription is not on the daily limit');
});

test('a hosted Supportium refuses subscriptions', async () => {
  const { raw, owner } = setup({ plans: undefined });
  assert.equal((await owner('GET', 'state')).plans, false);
  for (const kind of ['codex', 'claude-code', 'chatgpt']) assert.equal((await raw('POST', 'connections', { kind })).status, 404);
  const w = openWorkspace(join(dir, 'hosted'));
  assert.equal((await w.app.handle({ method: 'GET', path: '/api/owner/plans', owner: true })).status, 404);
  assert.equal(w.chatgpt, null);
  w.store.db.close();
});

test('the backup steps in when the first model fails, and the owner sees why', async () => {
  const { owner, visit, asked, broken } = setup();
  const on = await connect(owner);
  await owner('PUT', 'models', { main: { on, model: 'big' }, backup: { on, model: 'small' } });
  broken.add('big');
  assert.equal(await visit('bot_nila', 'Hi there'), 'from small');
  assert.deepEqual(asked, ['big', 'small']);
  assert.equal((await owner('GET', 'state')).aiToday, 1);
  broken.add('small');
  await visit('bot_nila', 'How long does delivery take?');
  assert.deepEqual((await owner('GET', 'state')).trouble, { [on]: 'small is down.' });
  broken.clear();
  await visit('bot_nila', 'Hi there');
  assert.deepEqual((await owner('GET', 'state')).trouble, {});
});

test('a skill that did something is not done again by the backup', async () => {
  let ran = 0;
  const { owner, visit, asked, broken } = setup({ callAction: async () => (ran++, 'Cancelled') }, async (_name, r) => {
    await r.tools.find((t) => t.name === 'run_skill')?.run({ name: 'Cancel it', input: { order: 'N-7' } });
  });
  const on = await connect(owner);
  await owner('POST', 'skills', { name: 'Cancel it', when: 'They want to cancel', steps: 'Cancel it.', walkthrough: [], form: [], on: true, action: { method: 'POST', url: 'https://shop.example/x', params: [{ name: 'order', about: 'number' }], confirm: false } });
  await owner('PUT', 'models', { main: { on, model: 'big' }, backup: { on, model: 'small' } });
  broken.add('big');
  await visit('bot_nila', 'Cancel order N-7');
  assert.deepEqual([ran, asked], [1, ['big']]);
});

test('each bot can have a model of its own, also after a hand-off', async () => {
  const { owner, store, visit, asked } = setup({}, async (name, r) => {
    if (name === 'main') return r.tools.find((t) => t.name === 'hand_off')?.run({ to: other.name });
  });
  const group = store.get('groups', 'grp_front')!;
  const other = store.get('bots', group.memberIds.find((id) => id !== group.leadId)!)!;
  const on = await connect(owner);
  await owner('PUT', 'models', { main: { on, model: 'main' } });
  await owner('PUT', `bots/${other.id}`, { ...other, model: { on, model: 'own' } });
  assert.equal(await visit('grp_front', 'Something for the other one'), 'from own');
  assert.deepEqual(asked, ['main', 'own']);
  // Disconnecting takes it out of every place that used it.
  await owner('DELETE', `connections/${on}`);
  const s = await owner('GET', 'state');
  assert.deepEqual([s.settings.models.main, s.settings.models.connections.length, s.bots.find((b: any) => b.id === other.id).model], [null, 0, null]);
});

test('settings from before 1.1 keep their provider, model and key', async () => {
  const at = join(dir, 'old');
  const w = openWorkspace(at, { keys: { openai: 'from-env' } });
  w.begin({ example: true, company: '' });
  const { models: _m, ...old } = w.app.settings();
  w.store.put('settings', { ...old, provider: { kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'a/b', hasKey: true } } as unknown as Settings);
  assert.deepEqual(w.app.settings().models, { connections: [{ id: 'first', kind: 'openai', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', hasKey: true }], main: { on: 'first', model: 'a/b' }, backup: null, desk: null });
  assert.ok(!('provider' in w.app.settings()));
  w.store.db.close();
});

test('the list of models leaves out the ones a bot cannot use', async () => {
  const s = createServer((_q, r) => r.end(JSON.stringify({ data: [{ id: 'z/chat', name: 'Zed', supported_parameters: ['tools'] }, { id: 'a/plain', supported_parameters: ['temperature'] }, { id: 'text-embedding-3' }, { id: 'gpt-chat' }] }))).listen(0);
  const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  assert.deepEqual(await openaiModels('', at), [{ id: 'gpt-chat', name: 'gpt-chat' }, { id: 'z/chat', name: 'Zed' }]);
  s.close();
});

/** Stands in for the Codex and Claude Code apps: writes down what it got, searches once, then answers. */
const fakeApps = (bin: string) => {
  mkdirSync(bin);
  const app = (name: string, body: string) => {
    writeFileSync(join(bin, name), `#!${process.execPath}\nconst fs = require('fs'), args = process.argv.slice(2), after = (f) => args[args.indexOf(f) + 1];\n${body}`);
    chmodSync(join(bin, name), 0o755);
  };
  const answer = `const prompt = fs.readFileSync(0, 'utf8');
const step = JSON.stringify(prompt.includes('What you did so far') ? { tool: 'answer', input: JSON.stringify({ text: /lantern\\d+/.exec(prompt)[0] }) } : { tool: 'search_knowledge', input: '{"query":"x"}' });
fs.appendFileSync(${JSON.stringify(join(dir, 'heard.jsonl'))}, JSON.stringify({ args, env: Object.keys(process.env), cwd: fs.readdirSync('.').length, rules: fs.readFileSync(RULES, 'utf8') }) + '\\n');
if (args.includes('limit')) { console.error('You have hit your usage limit.'); process.exit(1); }
`;
  app('codex', `if (args[0] === 'login') { console.error('Logged in using ChatGPT'); process.exit(0); }
if (args[0] === 'debug') { console.log(JSON.stringify({ models: [{ slug: 'gpt-x', display_name: 'GPT X', visibility: 'list' }, { slug: 'hidden', visibility: 'hide' }] })); process.exit(0); }
${answer.replace('RULES', `JSON.parse(args.find((a) => a.startsWith('model_instructions_file=')).split('=')[1])`)}
fs.writeFileSync(after('-o'), args.includes('--output-schema') ? step : 'plain');`);
  app('claude', `if (args[0] === 'auth') { console.log(JSON.stringify({ loggedIn: true, email: 'me@example.com' })); process.exit(0); }
${answer.replace('RULES', `after('--system-prompt-file')`)}
console.log(JSON.stringify({ type: 'result', is_error: false, result: 'plain', structured_output: args.includes('--json-schema') ? JSON.parse(step) : undefined }));`);
};

test('Codex and Claude Code answer through their own apps, with no key and nothing to touch', { skip: process.platform === 'win32' }, async () => {
  const bin = join(dir, 'bin');
  fakeApps(bin);
  const before = { ...process.env };
  process.env.PATH = bin;
  process.env.OPENAI_API_KEY = 'secret';
  try {
    assert.deepEqual(await cliState('codex'), { found: true, signedIn: true, note: 'Signed in with your ChatGPT account' });
    assert.deepEqual(await cliState('claude-code'), { found: true, signedIn: true, note: 'Signed in as me@example.com' });
    assert.deepEqual(await cliModels('codex'), [{ id: 'gpt-x', name: 'GPT X' }]);
    for (const kind of ['codex', 'claude-code'] as const) {
      let told = '';
      const tools: ModelRequest['tools'] = [
        { name: 'search_knowledge', description: 'Search.', schema: { type: 'object', properties: {}, required: ['query'] }, run: async () => 'lantern42' },
        { name: 'answer', description: 'Reply.', schema: { type: 'object', properties: {}, required: ['text'] }, run: async (i) => ((told = String(i.text)), STOP) },
      ];
      const ask = (model: Model, t = tools) => model.run({ system: 'You are Nila.', messages: [{ role: 'user', content: 'Which word?' }], tools: t, maxSteps: 4 });
      assert.equal(await ask(cliModel(kind, 'gpt-x')), '');
      assert.equal(told, 'lantern42');
      assert.equal(await ask(cliModel(kind, ''), []), 'plain');
      await assert.rejects(ask(cliModel(kind, 'limit')), /plan says its limit is reached/);
      assert.throws(() => cliModel(kind, '--dangerous'), /not right/);
    }
    const heard = readFileSync(join(dir, 'heard.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    for (const h of heard) {
      assert.ok(!h.env.includes('OPENAI_API_KEY'));
      assert.equal(h.cwd, 0, 'it starts in an empty folder');
      assert.match(h.rules, /^You are Nila\./);
    }
    assert.ok(heard[0].args.join(' ').includes('--sandbox read-only'));
    assert.equal(heard.at(-1).args[heard.at(-1).args.indexOf('--tools') + 1], '');
    process.env.PATH = join(dir, 'nowhere');
    assert.equal(findApp('codex'), null);
    assert.equal((await cliState('codex')).found, false);
  } finally {
    process.env.PATH = before.PATH;
    delete process.env.OPENAI_API_KEY;
  }
  assert.deepEqual(cleanEnv({ HOME: '/h', ANTHROPIC_API_KEY: 'x', SUPPORTIUM_SECRET: 'x', CODEX_HOME: '/c' }), { HOME: '/h', CODEX_HOME: '/c' });
});

test('on Windows, the program behind an npm start file is found without a shell', () => {
  const shim = (t: string) => `@ECHO off\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n)\r\nendLocal & "%_prog%"  "%dp0%\\${t}" %*`;
  assert.deepEqual(behindShim('/npm/codex.cmd', shim('node_modules\\@openai\\codex\\bin\\codex.js')), [process.execPath, '/npm/node_modules/@openai/codex/bin/codex.js']);
  assert.deepEqual(behindShim('/npm/claude.cmd', '"%dp0%\\node_modules\\x\\claude.exe" %*'), ['/npm/node_modules/x/claude.exe']);
  assert.equal(behindShim('/npm/x.cmd', '@echo hello'), null);
});

test('signing in with ChatGPT: once, checked, renewed, and only on the same computer', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const token = (claims: object) => {
    const body = `${part({ alg: 'RS256', kid: 'k1' })}.${part(claims)}`;
    return `${body}.${sign('sha256', Buffer.from(body), privateKey).toString('base64url')}`;
  };
  let nonce = '';
  let challenge = '';
  let refused = false;
  const forms: Record<string, string>[] = [];
  const said: any[] = [];
  const s = createServer(async (q, r) => {
    let raw = '';
    for await (const c of q) raw += c;
    const json = (o: object, status = 200) => r.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(o));
    if (q.url === '/.well-known/jwks.json') return json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] });
    if (q.url === '/.well-known/openid-configuration') return json({ revocation_endpoint: `${at}/revoke` });
    if (q.url === '/revoke') return forms.push(Object.fromEntries(new URLSearchParams(raw))), json({});
    if (q.url === '/api/accounts/oauth/token') {
      const f = Object.fromEntries(new URLSearchParams(raw));
      forms.push(f);
      if (f.grant_type === 'refresh_token') return refused ? json({ error: 'invalid_grant' }, 400) : json({ access_token: 'second', refresh_token: 'r2', expires_in: 3600 });
      assert.equal(createHash('sha256').update(f.code_verifier).digest('base64url'), challenge);
      return json({ access_token: 'first', refresh_token: 'r1', expires_in: 60, scope: 'openid chatgpt.tokens.use.direct', id_token: token({ iss: at, aud: 'oaiapp_1', nonce, email: 'me@example.com', exp: Date.now() / 1000 + 60 }) });
    }
    if (q.url === '/v1/models') return json({ models: [{ slug: 'gpt-x', display_name: 'GPT X', visibility: 'list' }, { slug: 'y', visibility: 'hide' }] });
    const body = JSON.parse(raw);
    said.push({ auth: q.headers.authorization, body });
    const first = !body.input.some((i: any) => i.type === 'function_call_output');
    r.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type: string, o: object = {}) => r.write(`event: ${type}\r\ndata: ${JSON.stringify({ type, ...o })}\r\n\r\n`);
    send('response.output_item.done', { item: { type: 'function_call', id: 'fc_1', status: 'completed', namespace: 'supportium', call_id: 'c1', name: first ? 'search' : 'answer', arguments: first ? '{"query":"x"}' : '{"text":"lantern42"}' } });
    send('response.completed');
    r.end();
  }).listen(0);
  const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  const kept: Record<string, string> = {};
  const gpt = openChatgpt({ read: (n) => kept[n] ?? '', write: (n, v) => void (kept[n] = v), auth: at, api: `${at}/v1` });
  const begin = () => {
    const u = new URL(gpt.begin('http://localhost:4100'));
    nonce = u.searchParams.get('nonce')!;
    challenge = u.searchParams.get('code_challenge')!;
    return u.searchParams;
  };
  const q = begin();
  assert.equal(q.get('redirect_uri'), 'http://127.0.0.1:4100/auth/callback');
  assert.equal(q.get('client_id'), 'dynamic_agent_client');
  const back = new URLSearchParams({ state: q.get('state')!, code: 'abc', client_id: 'oaiapp_1' });
  assert.equal(await gpt.finish(new URLSearchParams({ state: 'guess', code: 'abc' })), null);
  assert.deepEqual(await gpt.finish(back), { home: 'http://localhost:4100', how: 'ok' });
  assert.equal(await gpt.finish(back), null, 'an answer works once');
  assert.equal(gpt.signedIn(), 'me@example.com');
  assert.equal(begin().get('client_id'), 'oaiapp_1');

  // The first token is about to end, so two calls at once renew it a single time.
  await Promise.all([gpt.models(), gpt.models()]);
  assert.equal(forms.filter((f) => f.grant_type === 'refresh_token').length, 1);
  assert.deepEqual(await gpt.models(), [{ id: 'gpt-x', name: 'GPT X' }]);
  let told = '';
  await gpt.model('gpt-x').run({
    system: 'You are Nila.', messages: [{ role: 'user', content: 'Which word?' }], maxSteps: 3, tools: [
      { name: 'search', description: 'Search.', schema: { type: 'object', properties: {}, required: ['query'] }, run: async () => 'lantern42' },
      { name: 'answer', description: 'Reply.', schema: { type: 'object', properties: {}, required: ['text'] }, run: async (i) => ((told = String(i.text)), STOP) },
    ],
  });
  assert.equal(told, 'lantern42');
  assert.equal(said[0].auth, 'Bearer second');
  assert.deepEqual([said[0].body.store, said[0].body.stream, said[0].body.tools[0].type], [false, true, 'namespace']);
  assert.deepEqual(said[1].body.input.slice(1).map((i: any) => [i.type, i.id]), [['function_call', undefined], ['function_call_output', undefined]]);

  await gpt.signOut();
  assert.equal(gpt.signedIn(), '');
  assert.equal(forms.at(-1)!.token, 'r2');
  // A refused renewal ends the sign-in instead of trying for ever.
  const again = begin();
  await gpt.finish(new URLSearchParams({ state: again.get('state')!, code: 'abc', client_id: 'oaiapp_1' }));
  refused = true;
  await assert.rejects(gpt.models(), /Sign in again/);
  assert.equal(gpt.signedIn(), '');
  // A token meant for somebody else is not a sign-in.
  const other = begin();
  nonce = 'other';
  assert.equal((await gpt.finish(new URLSearchParams({ state: other.get('state')!, code: 'abc', client_id: 'oaiapp_1' })))!.how, 'unsure');
  s.close();

  const { raw } = setup();
  assert.equal((await raw('POST', 'plans/chatgpt')).status, 409);
  assert.equal((await raw('POST', 'plans/chatgpt', {}, 'http://localhost:4100')).status, 200);
});
