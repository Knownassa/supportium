// Files over the wire: plain bytes in, a blob out.
import type { Attached } from '../core/types.ts';

const wrong = async (res: Response) => Object.assign(new Error((await res.json().catch(() => ({}))).error ?? 'That did not work. Please try again.'), { status: res.status });

export const putFile = async (url: string, data: Blob, { name, secs }: { name: string; secs?: number }, headers: Record<string, string> = {}, credentials?: RequestCredentials): Promise<Attached> => {
  const res = await fetch(url, { method: 'POST', credentials, headers: { 'content-type': 'application/octet-stream', 'x-supportium-name': encodeURIComponent(name.slice(0, 200)), ...(secs && { 'x-supportium-secs': String(secs) }), ...headers }, body: data });
  if (!res.ok) throw await wrong(res);
  return res.json();
};
export const getFile = async (url: string, headers: Record<string, string> = {}, credentials?: RequestCredentials): Promise<Blob> => {
  const res = await fetch(url, { credentials, headers });
  if (!res.ok) throw await wrong(res);
  return res.blob();
};

/** Reads an answer that arrives line by line while it is being written, and returns the last line. */
export const readLines = async (res: Response, wrote: (text: string, bot: string) => void): Promise<any> => {
  const from = res.body!.getReader();
  const words = new TextDecoder();
  let rest = '';
  let text = '';
  let end: { status: number; body: any } | undefined;
  const take = (line: string) => {
    if (!line) return;
    const l = JSON.parse(line);
    if (l.status) end = l;
    else wrote((text = text.slice(0, l.from) + l.add), l.bot);
  };
  for (;;) {
    const { done, value } = await from.read();
    rest += words.decode(value, { stream: !done });
    const lines = rest.split('\n');
    rest = lines.pop()!;
    lines.forEach(take);
    if (done) break;
  }
  take(rest);
  if (!end) throw new Error('The answer stopped half way.');
  if (end.status >= 400) throw Object.assign(new Error(end.body?.error ?? ''), { status: end.status });
  return end.body;
};
export const LINES = 'application/x-ndjson';
export const inLines = (res: Response) => res.ok && (res.headers.get('content-type') ?? '').startsWith(LINES);

export const LARGEST = 10 * 1024 * 1024;
/** Large photos are made smaller here, which also leaves out where they were taken. */
export const smaller = async (f: File): Promise<Blob> => {
  if (!/^image\/(jpeg|png|webp|heic|heif|avif|bmp)$/.test(f.type) || typeof createImageBitmap !== 'function') return f;
  const plain = /^image\/(jpeg|png|webp)$/.test(f.type);
  try {
    const img = await createImageBitmap(f, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 2200 / Math.max(img.width, img.height));
    if (plain && scale === 1 && f.size < 1.5e6) return f;
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    return (await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.86))) ?? f;
  } catch {
    return f;
  }
};

