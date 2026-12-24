import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Host } from '../core/api.ts';
import type { SlackWords } from '../core/live.ts';

const API = 'https://slack.com/api';
const WHY: Record<string, string> = {
  invalid_auth: 'Slack does not know this bot token. Copy it again from OAuth & Permissions.',
  account_inactive: 'This Slack app was removed from the workspace. Install it again.',
  token_revoked: 'This Slack app was removed from the workspace. Install it again.',
  not_in_channel: 'The app is not in that channel yet. Write /invite and the name of the app there, then try again.',
  channel_not_found: 'Slack cannot find that channel. For a private one, invite the app to it first.',
  missing_scope: 'The Slack app may not do this yet. Disconnect it here and make it again with the button.',
  is_archived: 'That channel is archived.',
  ratelimited: 'Slack asks us to slow down. Try again in a minute.',
};

/** Slack's way of writing links, names and signs, as plain text. */
export const plainWords = (s: string) =>
  s
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, (_, url: string, name: string) => (name === url || url.endsWith(`//${name}`) ? url : `[${name}](${url})`))
    .replace(/<((?:https?|mailto|tel):[^|>]+)(?:\|([^>]+))?>/g, (_, url: string, name?: string) => name ?? url.replace(/^(mailto|tel):/, ''))
    .replace(/<[@#!][^|>]*\|([^>]+)>/g, '$1')
    .replace(/<[@#!][^>]*>/g, '')
    .replace(/(^|[\s(])\*(?=\S)([^*\n]*[^*\s])\*(?=$|[\s.,!?:;)])/g, '$1**$2**')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();

/** True when Slack itself sent this, less than five minutes ago. */
export const fromSlack = (secret: string, raw: string, headers: Record<string, unknown>, now = Date.now()) => {
  const at = String(headers['x-slack-request-timestamp'] ?? '');
  if (!secret || !/^\d+$/.test(at) || Math.abs(now / 1000 - Number(at)) > 300) return false;
  const ours = Buffer.from(`v0=${createHmac('sha256', secret).update(`v0:${at}:${raw}`).digest('hex')}`);
  const theirs = Buffer.from(String(headers['x-slack-signature'] ?? ''));
  return ours.length === theirs.length && timingSafeEqual(ours, theirs);
};

interface Kept { token: string; secret: string }

/** The owner's own Slack app. read and write keep its two keys encrypted. */
export const openSlack = ({ read, write, api = API }: { read: () => string; write: (v: string) => void; api?: string }) => {
  const keys = (): Kept => ({ token: '', secret: '', ...JSON.parse(read() || '{}') });
  const call = async (token: string, method: string, body: Record<string, string>) => {
    const res = await fetch(`${api}/${method}`, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body),
    }).catch(() => {
      throw new Error('Slack did not answer.');
    });
    const said = (await res.json().catch(() => ({ ok: false, error: `status ${res.status}` }))) as Record<string, any>;
    if (!said.ok) throw new Error(WHY[said.error] ?? `Slack refused it (${String(said.error).slice(0, 60)}).`);
    return said;
  };
  const send = (token: string, channel: string, text: string, thread?: string) => call(token, 'chat.postMessage', { channel, text, unfurl_links: 'false', unfurl_media: 'false', ...(thread && { thread_ts: thread }) });

  const photoOf = async (address: string) => {
    const url = new URL(address);
    if (url.protocol !== 'https:' || !/(^|\.)(slack-edge\.com|slack\.com|gravatar\.com)$/.test(url.hostname)) return '';
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return '';
    const bytes = Buffer.from(await res.arrayBuffer());
    return bytes.length > 80_000 ? '' : `data:${type};base64,${bytes.toString('base64')}`;
  };

  const face = (u: Record<string, any>) => ({ name: String(u.profile?.display_name || u.profile?.real_name || u.real_name || ''), email: String(u.profile?.email ?? '') });
  const host: NonNullable<Host['slack']> = {
    async join(channel, hello) {
      const first = await send(keys().token, channel, hello);
      return { channel: String(first.channel), name: channel.replace(/^#/, '') };
    },
    async people() {
      const out: { id: string; name: string; email: string }[] = [];
      for (let cursor = '', i = 0; i < 10; i++) {
        const r = await call(keys().token, 'users.list', { limit: '200', ...(cursor && { cursor }) });
        for (const u of r.members ?? []) if (!u.deleted && !u.is_bot && u.id !== 'USLACKBOT') out.push({ id: String(u.id), ...face(u) });
        cursor = String(r.response_metadata?.next_cursor ?? '');
        if (!cursor) break;
      }
      return out.sort((a, b) => a.name.localeCompare(b.name));
    },
    async connect(given, channel) {
      const me = await call(given.token, 'auth.test', {});
      const first = await send(given.token, channel, 'Supportium is connected. Tickets from your website show up here, and you answer them in their threads.');
      write(JSON.stringify(given));
      return { channel: String(first.channel), name: channel.replace(/^#/, ''), team: String(me.team ?? '') };
    },
    forget: () => write(''),
    post: async (channel, text, thread) => String((await send(keys().token, channel, text, thread)).ts),
    async who(user) {
      const { user: u } = await call(keys().token, 'users.info', { user });
      const p = u?.profile ?? {};
      const position = String(p.title ?? '').trim().slice(0, 60);
      return { ...face(u ?? {}), ...(position && { position }), photo: await photoOf(p.image_192 || p.image_72 || '').catch(() => '') };
    },
  };

  /** What Slack sends when someone writes in the channel. */
  const event = (raw: string, headers: Record<string, unknown>, hear: (m: SlackWords) => void): { status: number; body: unknown } => {
    let body: Record<string, any>;
    try {
      body = JSON.parse(raw);
    } catch {
      return { status: 400, body: { error: 'That request could not be read.' } };
    }
    // Slack checks the address once, before the keys are saved here.
    if (body.type === 'url_verification' && /^[\w-]{1,200}$/.test(String(body.challenge))) return { status: 200, body: { challenge: body.challenge } };
    if (!fromSlack(keys().secret, raw, headers)) return { status: 401, body: { error: 'This did not come from your Slack app.' } };
    const e = body.event ?? {};
    // Only people, and only in a thread. A file without words has nothing to pass on.
    if (body.type === 'event_callback' && e.type === 'message' && !e.bot_id && (!e.subtype || e.subtype === 'file_share') && e.user && e.thread_ts && e.thread_ts !== e.ts)
      hear({ channel: String(e.channel), thread: String(e.thread_ts), user: String(e.user), text: plainWords(String(e.text ?? '')), ts: String(e.ts) });
    return { status: 200, body: {} };
  };
  return { host, event };
};
