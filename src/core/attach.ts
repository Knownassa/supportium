// Files in a chat: who may send what, the checks every file goes through, and who may open it.

import type { Host } from './api.ts';
import { Refuse } from './check.ts';
import { checkFile, cleanName, MAX_FILE, PER_CHAT, PER_MESSAGE } from './files.ts';
import { newId } from './store.ts';
import type { Attached, ChatFile, Conversation, FileKind, Message, Settings } from './types.ts';

const DAY = 864e5;

/** What a chat takes. PDF and Office files need a virus scanner, whatever the owner switched on. */
export const takes = (s: Settings, scanner: boolean) => ({
  pictures: s.files?.pictures !== false,
  voice: s.files?.voice !== false,
  documents: scanner && s.files?.documents !== false,
});
const may = (t: ReturnType<typeof takes>, kind: FileKind) => ({ picture: t.pictures, voice: t.voice, document: t.documents, text: t.pictures })[kind];
const NOT_ON: Record<FileKind, string> = {
  picture: 'Pictures cannot be sent here.',
  voice: 'Voice messages cannot be sent here.',
  document: 'PDF and Office files cannot be sent here. Send a picture of it instead.',
  text: 'Files cannot be sent here.',
};

const bare = ({ conversationId: _c, by: _b, sent: _s, scanned: _w, createdAt: _a, ...f }: ChatFile): Attached => f;

export const createAttach = ({ host, now, settings }: { host: Host; now: () => string; settings: () => Settings }) => {
  const { store } = host;
  const of = (id: string) => store.list('files').filter((f) => f.conversationId === id);
  const forget = (f: ChatFile) => { host.files?.remove(f.id); store.remove('files', f.id); };

  /** Remembers what was turned away, so that the owner can see it. The file itself is not kept. */
  const stopped = (c: Conversation, by: ChatFile['by'], name: string, why: string) => {
    store.put('stopped', { id: newId('stp'), name: cleanName(name, /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? '').replace(/\.$/, ''), why, conversationId: c.id, by, createdAt: now() });
    for (const old of store.list('stopped').sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(50)) store.remove('stopped', old.id);
  };

  /** Checks a file and keeps it. Nobody can open it before this is through. */
  const take = async (c: Conversation, by: ChatFile['by'], name: string, data: Uint8Array, secs = 0): Promise<Attached> => {
    if (!host.files) throw new Refuse(400, 'Files cannot be sent here.');
    if (data.length > MAX_FILE) throw new Refuse(413, 'This file is too large. The most is 10 MB.');
    const mine = of(c.id);
    if (mine.length >= PER_CHAT) throw new Refuse(429, 'This chat holds enough files. Please start a new one.');
    if (mine.filter((f) => !f.sent && f.by === by).length >= PER_MESSAGE * 2) throw new Refuse(429, 'Send the files you have added first.');
    try {
      const f = await checkFile(data, name);
      if (!may(takes(settings(), !!host.scanner), f.kind)) throw new Refuse(422, NOT_ON[f.kind]);
      if (host.scanner) {
        // The scanner sees the file as it came. When it cannot look, nothing goes through.
        const said = await host.scanner.scan(data).catch((e) => {
          host.log?.(`The virus scanner did not answer: ${(e as Error).message}`);
          throw new Refuse(503, 'Files cannot be checked for viruses right now, so none can be sent. Try again in a few minutes.');
        });
        if (!said.clean) throw new Refuse(422, 'This file was stopped, because it holds a virus.');
      }
      const words = f.kind === 'voice' && host.hear ? await host.hear(f.data, f.type, f.name).catch((e) => (host.log?.(`A voice message was not written down: ${(e as Error).message}`), '')) : '';
      const file: ChatFile = {
        id: newId('fil'), kind: f.kind, name: f.name, type: f.type, size: f.data.length,
        ...(f.width && { width: f.width, height: f.height }),
        ...(f.kind === 'voice' && { secs: Math.min(3600, Math.max(1, Math.round(secs) || 1)) }),
        ...(words.trim() && { words: words.trim().slice(0, 4000) }),
        conversationId: c.id, by, sent: false, scanned: host.scanner ? 'scanner' : 'built-in', createdAt: now(),
      };
      await host.files.write(file.id, f.data);
      return bare(store.put('files', file));
    } catch (e) {
      if (e instanceof Refuse && e.status === 422) stopped(c, by, name, e.message);
      throw e;
    }
  };

  /** Puts files on a message. Only ones that this side sent into this chat, and only once. */
  const attach = (c: Conversation, ids: unknown, by: ChatFile['by']): Attached[] =>
    [...new Set(Array.isArray(ids) ? ids.slice(0, PER_MESSAGE).map(String) : [])].map((id) => {
      const f = store.get('files', id);
      if (!f || f.conversationId !== c.id || f.by !== by || f.sent) throw new Refuse(404, 'One of the files is not here any more. Add it again.');
      store.put('files', { ...f, sent: true });
      return bare(f);
    });

  const open = async (c: Conversation, id: string) => {
    const f = store.get('files', id);
    const data = f && f.conversationId === c.id ? await host.files?.read(f.id) : null;
    if (!f || !data) throw new Refuse(404, 'That file is not here any more.');
    return { file: f, data };
  };
  /** Someone took it off again before sending. */
  const drop = (c: Conversation, id: string, by: ChatFile['by']) => {
    const f = store.get('files', id);
    if (f && f.conversationId === c.id && f.by === by && !f.sent) forget(f);
  };
  /** The chat is gone, so its files go too. */
  const gone = (id: string) => { for (const f of of(id)) forget(f); };
  const tidy = () => {
    const old = new Date(Date.parse(now()) - DAY).toISOString();
    for (const f of store.list('files')) if (!f.sent && f.createdAt < old) forget(f);
  };
  return { take, attach, open, drop, gone, tidy };
};

export const sizeOf = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const WHAT: Record<FileKind, string> = { picture: 'picture', voice: 'voice message', document: 'document', text: 'text file' };

/** The files of a message in words, for a model or for Slack. from is the number of the first one. */
export const inWords = (files: Attached[] | undefined, from = 1) =>
  (files ?? []).map((f, i) => (f.kind === 'voice' ? `${from + i}. voice message, ${f.secs}s${f.words ? `: "${f.words}"` : ', not written down'}` : `${from + i}. ${WHAT[f.kind]} "${f.name}"`)).join('\n');

/** What someone said, with what they said out loud. */
export const saidIn = (m: Pick<Message, 'text' | 'files'>) => [m.text, ...(m.files ?? []).map((f) => f.words ?? '')].filter(Boolean).join('\n\n');

/** One line for a message, also when it is only a file. */
export const gist = (m: Pick<Message, 'text' | 'files'>) => saidIn(m) || (m.files ?? []).map((f) => f.name).join(', ');
