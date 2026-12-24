// Before anyone sees a visitor's screen, the visitor is asked. What they answered is
// written down, and it stays after the chat is deleted, without who they were.

import type { Attach } from './attach.ts';
import type { Host } from './api.ts';
import { obj } from './check.ts';
import { newId } from './store.ts';
import type { Attached, Consent, Conversation, Message, PageMap } from './types.ts';

const MOST = 5000;

const bytes = (picture: string) => Uint8Array.from(atob(picture.slice(picture.indexOf(',') + 1)), (c) => c.charCodeAt(0));

export const createConsent = ({ host, now, attach }: { host: Host; now: () => string; attach: Attach }) => {
  const { store } = host;

  const write = (c: Conversation, what: Pick<Consent, 'what' | 'answer' | 'by'> & Partial<Pick<Consent, 'page' | 'fileId'>>) => {
    store.put('consents', { id: newId('yes'), at: now(), conversationId: c.id, visitor: c.visitor, page: c.page, ...what });
    const all = store.list('consents');
    if (all.length > MOST) for (const old of all.sort((a, b) => a.at.localeCompare(b.at)).slice(0, all.length - MOST)) store.remove('consents', old.id);
  };
  const newest = (a: Consent, b: Consent) => b.at.localeCompare(a.at);
  const of = (id: string) => store.list('consents').filter((x) => x.conversationId === id).sort(newest);

  /** Chats whose picture is being checked right now. */
  const busy = new Set<string>();
  /** The visitor's answer to the last question about their screen. Returns what was shared, or null when nothing was asked. */
  const answer = async (c: Conversation, raw: unknown, page: PageMap | null): Promise<{ to: Message; yes: boolean; file?: Attached } | null> => {
    const body = obj(raw);
    const asking = () => c.messages.findLast((m) => m.look?.state === 'asking' && (!body.messageId || m.id === body.messageId));
    if (!asking() || busy.has(c.id)) return null;
    const yes = body.yes === true;
    // It goes through the same checks as any file, and first: when it is stopped, nothing has changed.
    let file: Attached | undefined;
    if (yes && page?.picture && host.files) {
      busy.add(c.id);
      try {
        file = await attach.shared(c, 'screen.jpg', bytes(page.picture));
      } finally {
        busy.delete(c.id);
      }
      // The chat may have moved on while the picture was checked.
      const fresh = store.get('conversations', c.id);
      if (fresh && fresh !== c) {
        for (const k of Object.keys(c)) delete (c as unknown as Record<string, unknown>)[k];
        Object.assign(c, fresh);
      }
    }
    const to = asking();
    if (!to) {
      if (file) attach.unshare(c, file.id);
      return null;
    }
    to.look = { ...to.look!, state: yes ? 'yes' : 'no' };
    if (yes && body.always === true) c.look = 'always';
    // A bot that was told no does not ask again in this chat. A person still can.
    if (!yes && to.look.by === 'bot') c.look = 'no';
    const who = to.from === 'person' ? store.get('people', to.personId ?? '')?.name : store.get('bots', to.botId ?? '')?.name;
    write(c, { what: 'screen', answer: !yes ? 'no' : body.always === true ? 'always' : 'yes', by: who || (to.from === 'person' ? 'The owner' : ''), ...(page?.path && { page: page.path }), ...(file && { fileId: file.id }) });
    return { to, yes, ...(file && { file }) };
  };
  /** From here on, the visitor is asked each time again. */
  const stop = (c: Conversation) => {
    if (c.look !== 'always') return false;
    delete c.look;
    write(c, { what: 'screen', answer: 'stopped', by: '' });
    return true;
  };
  /** The chat is gone. That someone agreed stays on the record, but not who. */
  const gone = (id: string) => {
    for (const x of of(id)) {
      const { fileId: _, ...rest } = x;
      store.put('consents', { ...rest, visitor: '', conversationId: '', page: '' });
    }
  };
  return { write, of, answer, stop, gone, all: () => store.list('consents').sort(newest) };
};
