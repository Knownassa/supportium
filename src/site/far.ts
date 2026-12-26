// The bot on the landing page, answering from a server. The server keeps nothing: it seals
// the chat, and this tab holds on to it and hands it back with the next message.

import type { Transport } from '../widget/chat.ts';
import { inLines, LINES, readLines } from '../widget/post.ts';

interface Answer { answer: any; sealed: string }

/** Answers from the server at this address, or inside the tab when that server cannot be reached for a new chat. */
export const farAway = (at: string, here: Transport): Transport => {
  let sealed = '';
  let last: { id: string } | undefined;

  const ask = async (path: string, body: unknown, token?: string, wrote?: (text: string, bot: string) => void) => {
    const res = await fetch(at, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(wrote && { accept: `${LINES}, application/json` }) },
      body: JSON.stringify({ path, body, token, sealed }),
    });
    const r = wrote && inLines(res) ? await readLines(res, wrote) : await res.json().catch(() => ({}));
    if (!res.ok || !(r as Answer).sealed) throw Object.assign(new Error(r.error ?? 'That did not work. Please try again.'), { status: res.ok ? 502 : res.status });
    ({ sealed } = r as Answer);
    return (r as Answer).answer;
  };
  const far = (path: string) => !!last && path.startsWith(`/api/chat/${last.id}`);

  return {
    ...here,
    async get(path, token) {
      // Nobody else writes in this chat, so there is nothing to look for on the server.
      if (far(path)) return structuredClone(last);
      const r = await here.get(path, token);
      return path.startsWith('/api/door/') ? { ...r, welcome: `${r.welcome} An AI model writes my answers, so please leave out anything private.`, takes: { pictures: false, voice: false, documents: false } } : r;
    },
    async post(path, body, token, wrote) {
      if (path === '/api/chat') {
        try {
          const r = await ask(path, body);
          last = r.conversation;
          return r;
        } catch {
          last = undefined;
          return here.post(path, body, token, wrote);
        }
      }
      if (!far(path)) return here.post(path, body, token, wrote);
      last = await ask(path, body, token, wrote);
      return structuredClone(last);
    },
  };
};
