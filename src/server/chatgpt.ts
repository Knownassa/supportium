// "Sign in with ChatGPT", OpenAI's own way for an open source app that someone runs on
// their own computer to use their ChatGPT plan: https://developers.openai.com/siwc/token-sharing-open-source
import { createHash, createPublicKey, randomBytes, randomUUID, verify } from 'node:crypto';
import { callTool, ModelError, STOP, wordsOf, type Model, type ModelInfo, type ModelRequest } from '../core/model.ts';

const SCOPE = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const PLAN = 'chatgpt.tokens.use.direct';
const AGAIN = 'Your ChatGPT sign-in has ended. Sign in again in Settings.';

interface Session { client: string; access: string; refresh: string; ends: number; from: number; who: string }
interface Begun { verifier: string; nonce: string; back: string; home: string; client: string; until: number }

export interface ChatgptOptions {
  /** Encrypted storage. */
  read(name: 'chatgpt' | 'chatgpt-host'): string;
  write(name: 'chatgpt' | 'chatgpt-host', value: string): void;
  auth?: string;
  api?: string;
}

const b64 = (b: Buffer) => b.toString('base64url');
const part = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

export const openChatgpt = ({ read, write, auth = 'https://auth.openai.com', api = 'https://api.openai.com/v1' }: ChatgptOptions) => {
  const begun = new Map<string, Begun>();
  const session = (): Session | null => {
    try {
      return JSON.parse(read('chatgpt'));
    } catch {
      return null;
    }
  };
  const keep = (s: Session | null) => write('chatgpt', s ? JSON.stringify(s) : '');
  const form = (url: string, fields: Record<string, string>) =>
    fetch(url, { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { accept: 'application/json' }, body: new URLSearchParams(fields) });

  /** Checks OpenAI's signature on who signed in. */
  const identity = async (token: string, client: string, nonce: string) => {
    const [head, body, mark] = token.split('.');
    const { kid, alg } = part(head);
    const { keys } = (await (await fetch(`${auth}/.well-known/jwks.json`, { signal: AbortSignal.timeout(15_000) })).json()) as { keys: (JsonWebKey & { kid?: string })[] };
    const jwk = keys.find((k) => k.kid === kid);
    if (!jwk || !['RS256', 'ES256'].includes(alg)) throw new Error('unknown key');
    const key = createPublicKey({ key: jwk, format: 'jwk' });
    const fine = verify('sha256', Buffer.from(`${head}.${body}`), alg === 'ES256' ? { key, dsaEncoding: 'ieee-p1363' } : key, Buffer.from(mark, 'base64url'));
    const claims = part(body);
    const issued = String(claims.iss).replace(/\/$/, '') === auth;
    if (!fine || !issued || ![claims.aud].flat().includes(client) || claims.nonce !== nonce || claims.exp * 1000 < Date.now()) throw new Error('not for us');
    return String(claims.email ?? claims.name ?? 'your account');
  };

  const store = (client: string, who: string, t: { access_token: string; refresh_token?: string; expires_in?: number; earliest_refresh_at?: number | string }, refresh = '') => {
    const from = typeof t.earliest_refresh_at === 'number' ? t.earliest_refresh_at * 1000 : Date.parse(String(t.earliest_refresh_at ?? '')) || 0;
    const s: Session = { client, who, access: t.access_token, refresh: t.refresh_token ?? refresh, ends: Date.now() + (t.expires_in ?? 3600) * 1000, from };
    keep(s);
    return s;
  };

  let refreshing: Promise<Session> | null = null;
  const renew = (s: Session) =>
    (refreshing ??= (async () => {
      const res = await form(`${auth}/api/accounts/oauth/token`, { grant_type: 'refresh_token', client_id: s.client, refresh_token: s.refresh, resource: api });
      if (res.status === 400 || res.status === 401) {
        keep(null);
        throw new ModelError(AGAIN);
      }
      if (!res.ok) throw new ModelError('OpenAI did not renew your sign-in. Try again in a moment.');
      return store(s.client, s.who, (await res.json()) as { access_token: string }, s.refresh);
    })().finally(() => (refreshing = null)));

  const token = async () => {
    const s = session();
    if (!s) throw new ModelError(AGAIN);
    // A few minutes early, unless OpenAI asked us to wait. Every refresh token works once.
    if (s.ends > Date.now() + 5 * 60_000 || (s.from > Date.now() && s.ends > Date.now())) return s.access;
    return (await renew(s)).access;
  };

  const explain = async (res: Response) => {
    const code = String(((await res.json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code ?? '');
    if (/usage_limit/.test(code) || res.status === 429) return 'Your ChatGPT plan says its limit is reached. Try again later.';
    if (/not_eligible/.test(code)) return 'This needs a ChatGPT Plus or Pro plan.';
    if (/unsupported/.test(code)) return 'This model cannot be used with a ChatGPT plan here. Pick another one.';
    if (res.status === 401) return AGAIN;
    return 'ChatGPT did not answer. Try again in a moment.';
  };

  /** Reads one streamed answer: its text and the tools it wants. */
  const answer = async (body: ReadableStream<Uint8Array>) => {
    let text = '';
    let rest = '';
    let done = false;
    const items: Record<string, any>[] = [];
    const read = new TextDecoder();
    for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
      rest += read.decode(chunk, { stream: true }).replace(/\r/g, '');
      let end: number;
      while ((end = rest.indexOf('\n\n')) >= 0) {
        const data = rest.slice(0, end).split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
        rest = rest.slice(end + 2);
        if (!data || data === '[DONE]') continue;
        const e = JSON.parse(data);
        if (e.type === 'response.output_text.delta') text += e.delta;
        else if (e.type === 'response.output_item.done') items.push(e.item);
        else if (e.type === 'response.completed') done = true;
        else if (e.type === 'response.failed' || e.type === 'response.incomplete' || e.type === 'error') {
          const code = String(e.response?.error?.code ?? e.code ?? e.error?.code ?? '');
          throw new ModelError(/usage_limit|rate_limit/.test(code) ? 'Your ChatGPT plan says its limit is reached. Try again later.' : 'ChatGPT stopped before it was done.');
        }
      }
    }
    if (!done) throw new ModelError('ChatGPT stopped before it was done.');
    return { text, calls: items.filter((i) => i.type === 'function_call') };
  };

  return {
    signedIn: () => session()?.who ?? '',
    /** The address where the owner signs in. home is where their dashboard is open, on this same computer. */
    begin(home: string) {
      for (const [k, b] of begun) if (b.until < Date.now()) begun.delete(k);
      let host = read('chatgpt-host');
      if (!host) write('chatgpt-host', (host = randomUUID()));
      const state = b64(randomBytes(24));
      const b: Begun = {
        verifier: b64(randomBytes(48)), nonce: b64(randomBytes(24)), home, client: session()?.client ?? 'dynamic_agent_client', until: Date.now() + 10 * 60_000,
        // OpenAI takes this address and no other. Only the port may differ.
        back: `http://127.0.0.1:${new URL(home).port || 80}/auth/callback`,
      };
      begun.set(state, b);
      return `${auth}/api/accounts/authorize?${new URLSearchParams({
        response_type: 'code', client_id: b.client, redirect_uri: b.back, scope: SCOPE, resource: api, state, nonce: b.nonce,
        code_challenge: b64(createHash('sha256').update(b.verifier).digest()), code_challenge_method: 'S256', ext_agent_host_id: host,
        ...(b.client === 'dynamic_agent_client' && { agent_name_hint: 'Supportium' }),
      })}`;
    },
    /** The owner comes back from OpenAI. Returns where to send them, or null when we did not begin this. */
    async finish(q: URLSearchParams): Promise<{ home: string; how: 'ok' | 'stopped' | 'refused' | 'plan' | 'unsure' } | null> {
      const state = q.get('state') ?? '';
      const b = begun.get(state);
      begun.delete(state);
      if (!b || b.until < Date.now()) return null;
      const code = q.get('code');
      if (q.get('error') || !code) return { home: b.home, how: 'stopped' };
      const client = q.get('client_id') || b.client;
      try {
        const res = await form(`${auth}/api/accounts/oauth/token`, { grant_type: 'authorization_code', client_id: client, code, code_verifier: b.verifier, redirect_uri: b.back, resource: api });
        if (!res.ok) return { home: b.home, how: 'refused' };
        const t = (await res.json()) as { access_token: string; id_token: string; scope?: string };
        if (!String(t.scope ?? '').split(' ').includes(PLAN)) return { home: b.home, how: 'plan' };
        store(client, await identity(t.id_token, client, b.nonce), t);
        return { home: b.home, how: 'ok' };
      } catch {
        return { home: b.home, how: 'unsure' };
      }
    },
    async signOut() {
      const s = session();
      keep(null);
      if (!s) return;
      try {
        const { revocation_endpoint: url } = (await (await fetch(`${auth}/.well-known/openid-configuration`, { signal: AbortSignal.timeout(8000) })).json()) as { revocation_endpoint?: string };
        if (url && new URL(url).origin === new URL(auth).origin) await form(url, { token: s.refresh, token_type_hint: 'refresh_token', client_id: s.client });
      } catch {
        // It is forgotten here either way, and can be ended at OpenAI too.
      }
    },
    async models(): Promise<ModelInfo[]> {
      const res = await fetch(`${api}/models`, { signal: AbortSignal.timeout(15_000), headers: { authorization: `Bearer ${await token()}` } });
      if (!res.ok) throw new ModelError(await explain(res));
      const { models = [] } = (await res.json()) as { models?: { slug: string; display_name?: string; visibility?: string }[] };
      return models.filter((m) => m.visibility === 'list').map((m) => ({ id: m.slug, name: m.display_name || m.slug }));
    },
    model: (model: string): Model => ({
      async run({ system, messages, tools, maxSteps }: ModelRequest) {
        const input: Record<string, unknown>[] = messages.map((m) => ({ role: m.role, content: m.content }));
        for (let i = 0; i < maxSteps; i++) {
          const res = await fetch(`${api}/responses`, {
            method: 'POST',
            signal: AbortSignal.timeout(120_000),
            headers: { 'content-type': 'application/json', authorization: `Bearer ${await token()}` },
            body: JSON.stringify({
              model, instructions: system, input, store: false, stream: true,
              ...(tools.length && {
                tools: [{ type: 'namespace', name: 'supportium', description: 'What this support bot can do.', tools: tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.schema })) }],
              }),
            }),
          });
          if (!res.ok || !res.body) throw new ModelError(await explain(res));
          const { text, calls } = await answer(res.body);
          if (!calls.length) return text;
          if (text) input.push({ role: 'assistant', content: text });
          for (const { id: _id, status: _s, ...c } of calls) {
            let given: unknown = null;
            try {
              given = JSON.parse(c.arguments || '{}');
            } catch {
              // callTool says what is wrong with it.
            }
            const result = await callTool(tools.find((t) => t.name === c.name), given);
            if (result === STOP) return '';
            input.push(c, { type: 'function_call_output', call_id: c.call_id, output: wordsOf(result) });
          }
        }
        throw new ModelError('The model took too many steps.');
      },
    }),
  };
};
