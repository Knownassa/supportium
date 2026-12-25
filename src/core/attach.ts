// Files in a chat: who may send what, the checks every file goes through, and who may open it.

import type { Host } from './api.ts';
import { Refuse, text } from './check.ts';
import { readBucket, readGuard } from './keep.ts';
import { checkFile, cleanName, MAX_FILE, PER_CHAT, PER_MESSAGE } from './files.ts';
import { newId } from './store.ts';
import { isSum, sumOf } from './sum.ts';
import type { Attached, Blocked, ChatFile, Conversation, FileKind, Guard, Message, Settings } from './types.ts';

const DAY = 864e5;

/** What a chat takes. PDF and Office files need a virus scanner, whatever the owner switched on. */
export const takes = (s: Settings, scanner: boolean) => ({
  pictures: s.files?.pictures !== false,
  voice: s.files?.voice !== false,
  documents: scanner && s.files?.documents !== false,
});
/** Whether something here knows viruses: a scanner beside Supportium, or an API that stopped the test virus. */
export const scans = (host: Host, s: Settings) => !!host.scanner || (!!host.guard && !!s.guard?.viruses);
const may = (t: ReturnType<typeof takes>, kind: FileKind) => ({ picture: t.pictures, voice: t.voice, document: t.documents, text: t.pictures })[kind];
const NOT_ON: Record<FileKind, string> = {
  picture: 'Pictures cannot be sent here.',
  voice: 'Voice messages cannot be sent here.',
  document: 'PDF and Office files cannot be sent here. Send a picture of it instead.',
  text: 'Files cannot be sent here.',
};

const bare = ({ conversationId: _c, by: _b, sent: _s, scanned: _w, was: _o, away: _y, createdAt: _a, ...f }: ChatFile): Attached => f;

export const createAttach = ({ host, now, settings }: { host: Host; now: () => string; settings: () => Settings }) => {
  const { store } = host;
  const of = (id: string) => store.list('files').filter((f) => f.conversationId === id);
  /** What went wrong last with the owner's own check and storage. Gone once it works again. */
  const trouble = { guard: '', bucket: '' };
  const watch = async <T>(what: keyof typeof trouble, work: () => Promise<T>) => {
    try {
      const r = await work();
      trouble[what] = '';
      return r;
    } catch (e) {
      trouble[what] = (e as Error).message;
      host.log?.(`${what === 'guard' ? 'The file check' : 'The storage for files'} did not work: ${trouble[what]}`);
      throw e;
    }
  };
  const forget = (f: ChatFile) => {
    const at = settings().bucket;
    if (!f.away || !at || !host.bucket) { host.files?.remove(f.id); store.remove('files', f.id); return; }
    // Nobody can open it from here on. If the storage does not answer now, the next tidy-up tries again.
    store.put('files', { ...f, conversationId: '', sent: false, createdAt: new Date(0).toISOString() });
    void watch('bucket', () => host.bucket!.remove(at, f.id)).then(() => store.remove('files', f.id), () => {});
  };
  /** Into the owner's own storage. When that does not answer, the file stays here, so that no visitor loses it. */
  const write = async (id: string, data: Uint8Array) => {
    const at = settings().bucket;
    if (at && host.bucket && await watch('bucket', () => host.bucket!.write(at, id, data)).then(() => true, () => false)) return true;
    await host.files!.write(id, data);
    return false;
  };
  const read = async (f: ChatFile) => {
    if (!f.away) return (await host.files?.read(f.id)) ?? null;
    const at = settings().bucket;
    return at && host.bucket ? watch('bucket', () => host.bucket!.read(at, f.id)) : null;
  };

  /** Remembers what was turned away, so that the owner can see it. The file itself is not kept. */
  const stopped = (c: Conversation, by: ChatFile['by'], name: string, why: string, sum = '') => {
    store.put('stopped', { id: newId('stp'), name: cleanName(name, /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? '').replace(/\.$/, ''), why, conversationId: c.id, by, ...(sum && { sum }), createdAt: now() });
    for (const old of store.list('stopped').sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(50)) store.remove('stopped', old.id);
  };

  const blocks = () => settings().blocked ?? [];
  const isBlocked = (f: { sum?: string; was?: string }) => blocks().some((b) => b.sum === f.sum || b.sum === f.was);
  /** Compares a file with its checksum. One from before 1.8 gets its first checksum here. */
  const same = async (f: ChatFile, data: Uint8Array) => {
    const sum = await sumOf(data);
    if (!sum || f.sum === sum) return true;
    if (f.sum) return false;
    const now = store.get('files', f.id);
    if (now) store.put('files', { ...now, sum });
    return true;
  };

  /** Checks a file and keeps it. Nobody can open it before this is through. */
  const take = async (c: Conversation, by: ChatFile['by'], name: string, data: Uint8Array, secs = 0, asked = false): Promise<Attached> => {
    if (!host.files) throw new Refuse(400, 'Files cannot be sent here.');
    if (data.length > MAX_FILE) throw new Refuse(413, 'This file is too large. The most is 10 MB.');
    const mine = of(c.id);
    if (mine.length >= PER_CHAT) throw new Refuse(429, 'This chat holds enough files. Please start a new one.');
    if (mine.filter((f) => !f.sent && f.by === by).length >= PER_MESSAGE * 2) throw new Refuse(429, 'Send the files you have added first.');
    // What the owner reads, where it says more than the visitor should know.
    let why = '';
    const was = await sumOf(data);
    try {
      if (isBlocked({ was })) {
        why = 'You blocked this file.';
        throw new Refuse(422, 'This file cannot be sent here.');
      }
      const f = await checkFile(data, name);
      const sum = await sumOf(f.data);
      if (isBlocked({ sum })) {
        why = 'You blocked this file.';
        throw new Refuse(422, 'This file cannot be sent here.');
      }
      const s = settings();
      if (!asked && !may(takes(s, scans(host, s)), f.kind)) throw new Refuse(422, NOT_ON[f.kind]);
      if (host.scanner) {
        // The scanner sees the file as it came. When it cannot look, nothing goes through.
        const said = await host.scanner.scan(data).catch((e) => {
          host.log?.(`The virus scanner did not answer: ${(e as Error).message}`);
          throw new Refuse(503, 'Files cannot be checked for viruses right now, so none can be sent. Try again in a few minutes.');
        });
        if (!said.clean) throw new Refuse(422, 'This file was stopped, because it holds a virus.');
      }
      if (s.guard && host.guard) {
        // It may be someone else's service, so it gets the clean copy: a photo without where it was taken.
        const said = await watch('guard', () => host.guard!.scan(s.guard!, { data: f.data, name: f.name, type: f.type })).catch(() => {
          throw new Refuse(503, 'Files cannot be checked right now, so none can be sent. Try again in a few minutes.');
        });
        if (!said.clean) {
          why = `${s.guard.name} stopped it${said.found ? `: ${said.found}` : '.'}`;
          throw new Refuse(422, 'This file did not pass the safety check, so it was not sent.');
        }
      }
      const words = f.kind === 'voice' && host.hear ? await host.hear(f.data, f.type, f.name).catch((e) => (host.log?.(`A voice message was not written down: ${(e as Error).message}`), '')) : '';
      const file: ChatFile = {
        id: newId('fil'), kind: f.kind, name: f.name, type: f.type, size: f.data.length,
        ...(f.width && { width: f.width, height: f.height }),
        ...(f.kind === 'voice' && { secs: Math.min(3600, Math.max(1, Math.round(secs) || 1)) }),
        ...(words.trim() && { words: words.trim().slice(0, 4000) }),
        ...(sum && { sum }), ...(was !== sum && { was }),
        conversationId: c.id, by, sent: false, scanned: host.scanner || (s.guard && host.guard) ? 'scanner' : 'built-in', createdAt: now(),
      };
      const away = await write(file.id, f.data);
      return bare(store.put('files', { ...file, ...(away && { away }) }));
    } catch (e) {
      if (e instanceof Refuse && e.status === 422) stopped(c, by, name, why || e.message, was);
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

  /** A picture that the visitor was asked for, and said yes to. */
  const shared = async (c: Conversation, name: string, data: Uint8Array) => attach(c, [(await take(c, 'visitor', name, data, 0, true)).id], 'visitor')[0];

  const unshare = (c: Conversation, id: string) => {
    const f = store.get('files', id);
    if (f?.conversationId === c.id) forget(f);
  };

  const open = async (c: Conversation, id: string) => {
    const f = store.get('files', id);
    const data = f && f.conversationId === c.id ? await read(f).catch(() => { throw new Refuse(503, 'That file cannot be opened right now. Try again in a few minutes.'); }) : null;
    if (!f || !data) throw new Refuse(404, 'That file is not here any more.');
    if (isBlocked(f)) throw new Refuse(403, 'This file is blocked, so it stays closed.');
    if (!(await same(f, data))) {
      host.log?.(`The file ${f.id} is not the one that was checked, so it stays closed.`);
      throw new Refuse(409, 'This file changed after it was checked, so it stays closed.');
    }
    return { file: f, data };
  };
  /** What the team can read about a file. */
  const facts = (c: Conversation, id: string) => {
    const f = store.get('files', id);
    if (!f || f.conversationId !== c.id) throw new Refuse(404, 'That file is not here any more.');
    return { sum: f.sum ?? '', was: f.was ?? '', by: f.by, scanned: f.scanned, away: !!f.away, at: f.createdAt, blocked: isBlocked(f) };
  };
  /** Blocks a file for good, or lets it in again. It goes by the checksum, so another name does not help. */
  const block = (method: string, sum: string | undefined, body: Record<string, any>): Blocked[] => {
    const f = body.file ? store.get('files', String(body.file)) : undefined;
    // What came is what someone would send again. A cleaned copy has a checksum of its own, and both are known.
    const which = String(sum ?? (f ? f.was ?? f.sum : body.sum) ?? '').trim().toLowerCase();
    if (!isSum(which)) throw new Refuse(400, 'A SHA-256 checksum has 64 characters, from 0 to 9 and a to f.');
    const rest = blocks().filter((b) => b.sum !== which);
    if (method === 'POST' && rest.length >= 1000) throw new Refuse(400, 'A thousand blocked files is the most.');
    const next = method === 'DELETE' ? rest : [{ sum: which, name: f?.name ?? text(body.name, 100, 'Name'), at: now() }, ...rest];
    store.put('settings', { ...settings(), blocked: next });
    return next;
  };
  /** Looks at every file again, some at a time: is each one still here, and still the one that was checked? */
  const verify = async (after: string) => {
    const todo = kept().sort((a, b) => a.id.localeCompare(b.id)).filter((f) => f.id > after);
    const until = Date.now() + 10_000;
    const bad: { name: string; conversationId: string; why: string }[] = [];
    let last = after;
    let done = 0;
    let first = 0;
    for (const f of todo) {
      if (Date.now() > until || done >= 40) break;
      const data = await later(read(f));
      // Someone may have deleted the chat meanwhile.
      if (store.get('files', f.id)?.conversationId) {
        if (!data) bad.push({ name: f.name, conversationId: f.conversationId, why: 'It is not here any more.' });
        else if (!(await same(f, data))) bad.push({ name: f.name, conversationId: f.conversationId, why: 'It is not the file that was checked.' });
        else if (!f.sum) first++;
      }
      last = f.id;
      done++;
    }
    return { done, first, bad, after: last, left: todo.length - done };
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

  // ------------------------------------------------------------- the owner's own check and storage
  const kept = () => store.list('files').filter((f) => f.conversationId);
  const about = () => {
    const all = kept();
    return { kept: { here: all.filter((f) => !f.away).length, away: all.filter((f) => f.away).length, size: all.reduce((n, f) => n + f.size, 0) }, trouble: { ...trouble } };
  };
  const later = async <T>(work: Promise<T>) => work.catch((e) => { throw new Refuse(502, (e as Error).message); });

  const guard = async (method: string, body: Record<string, any>) => {
    const { guard: old, ...rest } = settings();
    if (method === 'DELETE') {
      host.guard?.forget();
      trouble.guard = '';
      store.put('settings', rest);
      return {};
    }
    if (!host.guard) throw new Refuse(400, 'This works once Supportium runs on your own server.');
    const next = readGuard(body, old);
    const key = text(body.key, 2000, 'Key');
    if (/[^\x20-\x7e]/.test(key)) throw new Refuse(400, 'That key has signs that no key can have.');
    // A saved key never follows a change of address: it could be sent to the wrong place.
    const moved = !!old && new URL(old.url).origin !== new URL(next.url).origin;
    const hasKey = !!key || (!!old?.hasKey && !moved);
    if (moved && old!.hasKey && !key) throw new Refuse(400, 'Paste the key for this address.');
    const made: Guard = { ...next, hasKey, viruses: false };
    const { viruses } = await later(host.guard.connect(made, key || (hasKey ? undefined : '')));
    trouble.guard = '';
    store.put('settings', { ...settings(), guard: { ...made, viruses } });
    return { ...made, viruses };
  };

  const bucket = async (method: string, verb: string | undefined, body: Record<string, any>) => {
    const { bucket: old, ...rest } = settings();
    const away = kept().filter((f) => f.away);
    const first = () => { throw new Refuse(409, `${away.length === 1 ? 'One file is' : `${away.length} files are`} in ${old?.name ?? 'your storage'}. Bring them back first, so that they still open.`); };
    if (method === 'DELETE') {
      if (away.length && body.leave !== true) first();
      // They stay where they are, but nothing here points at them any more.
      for (const f of store.list('files').filter((x) => x.away)) store.remove('files', f.id);
      host.bucket?.forget();
      trouble.bucket = '';
      store.put('settings', rest);
      return {};
    }
    if (!host.bucket) throw new Refuse(400, 'This works once Supportium runs on your own server.');
    if (method === 'POST' && verb === 'move') {
      if (!old) throw new Refuse(400, 'Connect your storage first.');
      const home = body.home === true;
      const todo = home ? away : kept().filter((f) => !f.away);
      const until = Date.now() + 15_000;
      let done = 0;
      for (const f of todo) {
        if (Date.now() > until || done >= 25) break;
        const data = await later(read(f));
        // Someone may have deleted the chat, or the file in the storage, meanwhile.
        const now = () => { const x = store.get('files', f.id); return x?.conversationId ? x : null; };
        const leave = () => watch('bucket', () => host.bucket!.remove(old, f.id)).catch(() => {});
        if (!data) { if (now()) store.remove('files', f.id); }
        else if (now()) {
          if (home) await host.files!.write(f.id, data);
          else await later(watch('bucket', () => host.bucket!.write(old, f.id, data)));
          const x = now();
          if (x) store.put('files', { ...x, away: home ? undefined : true });
          if (home) await leave();
          if (!home || !x) host.files!.remove(f.id);
          if (!home && !x) await leave();
        }
        done++;
      }
      return { left: Math.max(0, todo.length - done) };
    }
    const next = readBucket(body);
    const secret = text(body.secret, 400, 'Secret');
    const same = !!old && old.endpoint === next.endpoint && old.keyId === next.keyId;
    if (!secret && !same) throw new Refuse(400, 'Paste the secret for this access key.');
    if (old && away.length && (old.endpoint !== next.endpoint || old.bucket !== next.bucket || old.folder !== next.folder)) first();
    await later(host.bucket.connect(next, secret || undefined));
    trouble.bucket = '';
    store.put('settings', { ...settings(), bucket: next });
    return next;
  };
  return { take, attach, shared, unshare, open, facts, block, verify, drop, gone, tidy, about, guard, bucket };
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
export type Attach = ReturnType<typeof createAttach>;
