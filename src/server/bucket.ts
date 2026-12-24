import { createHash, createHmac, randomBytes } from 'node:crypto';
import type { Host } from '../core/api.ts';
import type { Bucket } from '../core/types.ts';
import { reachable } from './web.ts';

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');
const mac = (key: Uint8Array | string, s: string) => createHmac('sha256', key).update(s).digest();
const part = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** The signature that S3 and everything like it asks for (AWS Signature Version 4). */
export const signed = (b: Bucket, secret: string, method: string, name: string, body: Uint8Array | string, at = new Date()) => {
  const { host } = new URL(b.endpoint);
  const path = `/${[b.bucket, ...`${b.folder}${name}`.split('/')].map(part).join('/')}`;
  const stamp = at.toISOString().replace(/[-:]|\.\d+/g, '');
  const day = stamp.slice(0, 8);
  const hash = sha(body);
  const headers = { host, 'x-amz-content-sha256': hash, 'x-amz-date': stamp };
  const names = Object.keys(headers).join(';');
  const scope = `${day}/${b.region}/s3/aws4_request`;
  const plain = [method, path, '', ...Object.entries(headers).map(([k, v]) => `${k}:${v}`), '', names, hash].join('\n');
  const key = [day, b.region, 's3', 'aws4_request'].reduce<Uint8Array | string>((k, s) => mac(k, s), `AWS4${secret}`);
  const signature = createHmac('sha256', key).update(['AWS4-HMAC-SHA256', stamp, scope, sha(plain)].join('\n')).digest('hex');
  return { url: `${b.endpoint}${path}`, headers: { 'x-amz-content-sha256': hash, 'x-amz-date': stamp, authorization: `AWS4-HMAC-SHA256 Credential=${b.keyId}/${scope}, SignedHeaders=${names}, Signature=${signature}` } };
};

/** What went wrong, in words that say what to do next. */
const explain = (status: number, said: string, b: Bucket) => {
  const tag = (t: string) => new RegExp(`<${t}>([^<]{1,200})</${t}>`).exec(said)?.[1] ?? '';
  const code = tag('Code');
  const region = tag('Region');
  if (code === 'NoSuchBucket') return `There is no bucket named ${b.bucket} at this address.`;
  if (code === 'InvalidAccessKeyId') return 'The storage does not know this access key ID.';
  if (code === 'SignatureDoesNotMatch') return 'The secret does not belong to this access key ID.';
  if (code === 'AuthorizationHeaderMalformed' || code === 'PermanentRedirect' || (status >= 300 && status < 400)) return region ? `This bucket is in the region ${region}.` : 'This bucket is in another region. Check the address and the region.';
  if (code === 'RequestTimeTooSkewed') return 'The clock of this server is wrong, so the storage refused it.';
  if (status === 401 || status === 403) return 'The key may not read, write and delete in this bucket.';
  return `The storage answered with an error (${status}${code && `, ${code}`}).`;
};

/** Storage of the owner's own for files of chats. Each one is encrypted here before it leaves. */
export const openBucket = ({ read, write, anywhere, vault }: { read: () => string; write: (v: string) => void; anywhere: boolean; vault: { sealBytes(b: Uint8Array): Buffer; openBytes(b: Buffer): Buffer | null } }): NonNullable<Host['bucket']> => {
  const ask = async (b: Bucket, method: 'PUT' | 'GET' | 'DELETE', name: string, body: Uint8Array | string = '', secret = read()) => {
    await reachable(b.endpoint, anywhere);
    const { url, headers } = signed(b, secret, method, name, body);
    const res = await fetch(url, { method, headers, redirect: 'manual', signal: AbortSignal.timeout(30_000), ...(method === 'PUT' && { body: body as BodyInit }) }).catch((e: Error) => {
      throw new Error(e.name === 'TimeoutError' ? 'The storage took longer than 30 seconds.' : 'The storage did not answer.');
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const said = (await res.text()).slice(0, 4000);
    if (res.status === 404 && method !== 'PUT' && !/NoSuchBucket/.test(said)) return null;
    throw new Error(explain(res.status, said, b));
  };
  const named = (id: string) => {
    if (!/^fil_[a-z0-9]{6,20}$/.test(id)) throw new Error('Not a file of ours.');
    return id;
  };
  return {
    async connect(b, secret) {
      const use = secret ?? read();
      const name = `supportium-test-${randomBytes(6).toString('hex')}`;
      const sent = randomBytes(64);
      await ask(b, 'PUT', name, sent, use);
      const back = await ask(b, 'GET', name, '', use);
      await ask(b, 'DELETE', name, '', use);
      if (!back?.equals(sent)) throw new Error('A test file did not come back the way it was sent.');
      if (secret !== undefined) write(secret);
    },
    forget: () => write(''),
    write: async (b, id, data) => void (await ask(b, 'PUT', named(id), vault.sealBytes(data))),
    async read(b, id) {
      const sealed = await ask(b, 'GET', named(id));
      if (!sealed) return null;
      const data = vault.openBytes(sealed);
      if (!data) throw new Error('A file in the storage could not be decrypted here.');
      return data;
    },
    remove: async (b, id) => void (await ask(b, 'DELETE', named(id))),
  };
};
