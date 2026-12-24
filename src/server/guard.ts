import type { Host } from '../core/api.ts';
import { readVerdict } from '../core/keep.ts';
import type { Guard } from '../core/types.ts';
import { reachable } from './web.ts';

/** One white dot, for finding out whether the API lets a good file through. */
const DOT = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC', 'base64');
/** The test every virus scanner knows. It does nothing. Kept in pieces, so that no scanner stops this file. */
const TEST = Buffer.from(['X5O!P%@AP[4\\PZX54(P^)7CC)7}', '$EICAR-STANDARD-', 'ANTIVIRUS-TEST-FILE!', '$H+H*'].join(''));

/** An API of the owner's own that looks at files. read and write keep its key encrypted. */
export const openGuard = ({ read, write, anywhere }: { read: () => string; write: (v: string) => void; /** Also an address on a private network. Only where one person runs Supportium for themselves. */ anywhere: boolean }): NonNullable<Host['guard']> => {
  const scan = async (g: Guard, f: { data: Uint8Array; name: string; type: string }, key = read()) => {
    const url = await reachable(g.url, anywhere);
    const form = new FormData();
    if (g.send === 'form') form.append(g.field, new Blob([f.data as BlobPart], { type: f.type }), f.name);
    const res = await fetch(url, {
      method: 'POST',
      // A key never follows a redirect to somewhere else.
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
      headers: {
        accept: 'application/json',
        ...(g.send === 'file' && { 'content-type': f.type, 'x-file-name': encodeURIComponent(f.name) }),
        ...(key && { [g.header]: /^authorization$/i.test(g.header) && !/\s/.test(key) ? `Bearer ${key}` : key }),
      },
      body: g.send === 'form' ? form : (f.data as BodyInit),
    }).catch((e: Error) => {
      throw new Error(e.name === 'TimeoutError' ? 'It took longer than 30 seconds.' : /redirect/i.test(String((e.cause as Error)?.message ?? e.message)) ? 'It leads to another address. Use the final one.' : 'That address did not answer.');
    });
    const raw = (await res.text()).slice(0, 100_000);
    if (res.status === 401 || res.status === 403) throw new Error('It refused the key.');
    let said: unknown;
    try { said = JSON.parse(raw); } catch { throw new Error(res.ok ? 'Its answer was not JSON.' : `It answered with an error (${res.status}).`); }
    // Some answer with an error when they find something. That still counts as a no, but never as a yes.
    if (res.ok) return readVerdict(said);
    const verdict = (() => { try { return readVerdict(said); } catch { return null; } })();
    if (verdict && !verdict.clean) return verdict;
    throw new Error(`It answered with an error (${res.status}).`);
  };
  return {
    scan: (g, f) => scan(g, f),
    async connect(g, key) {
      const use = key ?? read();
      if (use && /^http:/.test(g.url) && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(g.url)) throw new Error('Without https:// the key would travel in the open.');
      const good = await scan(g, { data: DOT, name: 'supportium-test.png', type: 'image/png' }, use);
      if (!good.clean) throw new Error('It stopped a harmless white dot, so it would stop everything.');
      const viruses = await scan(g, { data: TEST, name: 'supportium-test.txt', type: 'text/plain' }, use).then((v) => !v.clean, () => false);
      if (key !== undefined) write(key);
      return { viruses };
    },
    forget: () => write(''),
  };
};
