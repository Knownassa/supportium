import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { createApp } from '../src/core/api.ts';
import { STOP, type Tool } from '../src/core/model.ts';
import { soFar } from '../src/core/sofar.ts';
import { MemoryStore } from '../src/core/store.ts';
import { seed } from '../src/core/seed.ts';
import { anthropicModel, openaiModel } from '../src/server/models.ts';
import { serveApi } from '../src/server/http.ts';
import { readLines } from '../src/widget/post.ts';

const closers: (() => void)[] = [];
after(() => closers.forEach((c) => c()));
const serve = async (on: (req: IncomingMessage, res: ServerResponse, body: any) => unknown) => {
  const s = createServer(async (req, res) => {
    if (on.length < 3) return void on(req, res, null);
    let raw = '';
    for await (const c of req) raw += c;
    await on(req, res, JSON.parse(raw || '{}'));
  }).listen(0);
  await new Promise((ok) => s.once('listening', ok));
  closers.push(() => { s.closeAllConnections(); s.close(); });
  return `http://localhost:${(s.address() as AddressInfo).port}`;
};
const pieces = (s: string, n = 5) => s.match(new RegExp(`[\\s\\S]{1,${n}}`, 'g'))!;
const WORDS = 'Matte hides fingerprints.\nIt costs "120" taka 🎁, \\ no more.';
const ARGS = JSON.stringify({ text: WORDS, based_on: 'knowledge' });
const answer = (told: string[]): Tool[] => [{ name: 'answer', shows: 'text', description: '', schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text', 'based_on'] }, run: async (i) => (told.push(String(i.text)), STOP) }];
const ask = (told: string[], wrote?: (t: string) => void) => ({ system: 's', messages: [{ role: 'user' as const, content: 'Which paper?' }], tools: answer(told), maxSteps: 4, wrote });
/** Every piece must be the start of what comes next. */
const grows = (seen: string[]) => {
  assert.ok(seen.length > 4, `${seen.length} pieces`);
  for (const [i, s] of seen.entries()) assert.ok(WORDS.startsWith(s) && s.length > (seen[i - 1]?.length ?? 0), JSON.stringify(s));
  assert.equal(seen.at(-1), WORDS);
};

test('words are read out of JSON that is still being written', () => {
  const json = String.raw`{"based_on": "chat", "text": "Say \"hi\" \u0995\ud83c\udf81\n- one", "x": 1}`;
  let last = '';
  for (let n = 1; n <= json.length; n++) {
    const now = soFar(json.slice(0, n), 'text');
    if (now === null) { assert.equal(last, ''); continue; }
    assert.ok(now.startsWith(last), `${last} > ${now}`);
    last = now;
  }
  assert.equal(last, 'Say "hi" ক🎁\n- one');
  assert.equal(soFar(String.raw`{"question": "a \"text\": \"trap\" "`, 'text'), null);
});

test('OpenAI and the like: the answer grows, and the tool gets it whole', async () => {
  const bodies: any[] = [];
  const at = await serve((_req, res, body) => {
    bodies.push(body);
    res.setHeader('content-type', 'text/event-stream');
    const say = (e: unknown) => res.write(`data: ${JSON.stringify(e)}\n\n`);
    say({ choices: [{ delta: { role: 'assistant', content: '' } }] });
    say({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', extra_content: { google: { thought_signature: 'sig' } }, function: { name: 'answer', arguments: '' } }] } }] });
    for (const p of pieces(ARGS)) say({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: p } }] } }] });
    say({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] });
    say({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 4, prompt_tokens_details: { cached_tokens: 3 } } });
    res.end('data: [DONE]\n\n');
  });
  const told: string[] = [];
  const seen: string[] = [];
  const used: unknown[] = [];
  await openaiModel('k', 'm', at).run({ ...ask(told, (t) => seen.push(t)), used: (t) => used.push(t) });
  assert.equal(bodies[0].stream, true);
  assert.deepEqual(told, [WORDS]);
  assert.deepEqual(used, [{ in: 7, out: 4, read: 3, write: 0 }]);
  grows(seen);
});

test('two tools with the same number are kept apart, and what a provider adds goes back to it', async () => {
  const bodies: any[] = [];
  const at = await serve((_req, res, body) => {
    bodies.push(body);
    res.setHeader('content-type', 'text/event-stream');
    const calls = bodies.length === 1 ? [['a', 'look', '{"q":"1"}'], ['b', 'look', '{"q":"2"}']] : [['c', 'answer', ARGS]];
    for (const [id, name, args] of calls) res.write(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id, extra_content: { mark: id }, function: { name, arguments: args } }] } }] })}\n\n`);
    res.end(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] })}\n\n`);
  });
  const told: string[] = [];
  const looked: string[] = [];
  const r = ask(told, () => {});
  r.tools.push({ name: 'look', description: '', schema: { type: 'object', properties: {}, required: [] }, run: async (i) => (looked.push(String(i.q)), 'ok') });
  await openaiModel('k', 'm', at).run(r);
  assert.deepEqual([looked, told], [['1', '2'], [WORDS]]);
  assert.deepEqual(bodies[1].messages.find((m: any) => m.tool_calls).tool_calls.map((c: any) => [c.id, c.extra_content.mark, c.index]), [['a', 'a', undefined], ['b', 'b', undefined]]);
});

test('a provider that cannot send pieces is asked for the whole answer, once and from then on', async () => {
  const kinds: boolean[] = [];
  const at = await serve((_req, res, body) => {
    kinds.push(!!body.stream);
    if (body.stream) { res.statusCode = 400; return res.end('{}'); }
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { tool_calls: [{ id: 'c', type: 'function', function: { name: 'answer', arguments: ARGS } }] } }] }));
  });
  const told: string[] = [];
  const m = openaiModel('k', 'm', at);
  await m.run(ask(told, () => {}));
  await m.run(ask(told, () => {}));
  assert.deepEqual(kinds, [true, false, false]);
  assert.deepEqual(told, [WORDS, WORDS]);
});

test('an answer that breaks off is never taken for a whole one', async () => {
  const at = await serve((_req, res, _body) => {
    res.setHeader('content-type', 'text/event-stream');
    res.end(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c', function: { name: 'answer', arguments: '{"text":"Half' } }] } }] })}\n\n`);
  });
  const told: string[] = [];
  await assert.rejects(openaiModel('k', 'm', at).run(ask(told, () => {})), /stopped before it was done/);
  assert.deepEqual(told, []);
});

test('Claude: the answer grows, and the tool gets it whole', async () => {
  const bodies: any[] = [];
  const at = await serve((_req, res, body) => {
    bodies.push(body);
    res.setHeader('content-type', 'text/event-stream');
    const say = (type: string, more: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
    say('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
    say('content_block_start', { index: 0, content_block: { type: 'tool_use', id: 't', name: 'answer', input: {} } });
    for (const p of pieces(ARGS)) say('content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json: p } });
    say('content_block_stop', { index: 0 });
    say('message_delta', { delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 8 } });
    say('message_stop', {});
    res.end();
  });
  const told: string[] = [];
  const seen: string[] = [];
  await anthropicModel('k', 'claude-x', at).run(ask(told, (t) => seen.push(t)));
  assert.equal(bodies[0].stream, true);
  assert.equal(bodies[0].tools[0].eager_input_streaming, true);
  assert.deepEqual(told, [WORDS]);
  grows(seen);
});

test('the chat reads the answer while it is written, and the whole chat at the end', async () => {
  const store = new MemoryStore();
  seed(store, new Date().toISOString());
  const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  const app = createApp({ store, now: () => new Date().toISOString(), model: () => ({
    async run({ tools, wrote }) {
      for (const n of [5, 12, 25]) { wrote?.('Matte hides fingerprints. '.slice(0, n)); await wait(70); }
      await tools.find((t) => t.name === 'answer')!.run({ text: 'Matte hides fingerprints.', based_on: 'general' });
      return '';
    },
  }) });
  const at = await serve((req: IncomingMessage, res: ServerResponse) => serveApi(req, res, new URL(req.url!, 'http://x').pathname, { workspace: { app, store } as never, who: () => null }));
  const post = (path: string, body: unknown, more = {}) => fetch(at + path, { method: 'POST', headers: { 'content-type': 'application/json', ...more }, body: JSON.stringify(body) });
  const { token, conversation: { id } } = await (await post('/api/chat', { door: 'main' })).json() as any;
  const live = { 'x-supportium-chat': token, accept: 'application/x-ndjson, application/json' };
  const res = await post(`/api/chat/${id}/message`, { text: 'Matte or glossy?' }, live);
  assert.match(res.headers.get('content-type')!, /^application\/x-ndjson/);
  const seen: string[] = [];
  const bots = new Set<string>();
  const c = await readLines(res, (t, b) => { seen.push(t); bots.add(b); });
  assert.deepEqual(seen, ['Matte', 'Matte hides ', 'Matte hides fingerprints.']);
  assert.equal(c.messages.at(-1).text, 'Matte hides fingerprints.');
  assert.deepEqual([...bots], [c.messages.at(-1).botId]);
  // Who does not ask for it gets plain JSON, and so does a mistake.
  const plain = await post(`/api/chat/${id}/message`, { text: 'And glossy?' }, { 'x-supportium-chat': token });
  assert.match(plain.headers.get('content-type')!, /^application\/json/);
  const wrong = await post(`/api/chat/${id}/message`, { text: '' }, live);
  assert.equal(wrong.status, 400);
  assert.match((await wrong.json() as any).error, /Your message is empty/);
});
