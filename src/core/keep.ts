// The two services an owner can bring for files: an API that checks them, and storage that holds them.
import { Refuse, text } from './check.ts';
import type { Bucket, Guard } from './types.ts';

/** The region that belongs to an address, where the address says it. */
export const regionOf = (endpoint: string) => {
  const host = URL.canParse(endpoint) ? new URL(endpoint).hostname : '';
  if (/(^|\.)r2\.cloudflarestorage\.com$/.test(host)) return 'auto';
  return /^s3[.-]([a-z0-9-]+)\.(?:amazonaws|backblazeb2|wasabisys)\.com$/.exec(host)?.[1] ?? /^([a-z0-9-]+)\.digitaloceanspaces\.com$/.exec(host)?.[1] ?? 'us-east-1';
};

const address = (v: unknown, what: string) => {
  const raw = text(v, 400, what, true).replace(/\/+$/, '');
  const url = URL.canParse(raw) ? new URL(raw) : null;
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password) throw new Refuse(400, `${what} should start with https://`);
  return url;
};

export const readGuard = (b: Record<string, unknown>, old?: Guard): Omit<Guard, 'hasKey' | 'viruses'> => {
  const url = address(b.url, 'The address');
  const header = text(b.header, 60, 'Header') || 'Authorization';
  if (!/^[a-z0-9-]+$/i.test(header) || /^(host|content-length|content-type|connection|transfer-encoding|cookie)$/i.test(header)) throw new Refuse(400, 'That header cannot carry a key. Many services use Authorization or X-API-Key.');
  const field = text(b.field, 60, 'Form field') || 'file';
  if (!/^[\w.-]+$/.test(field)) throw new Refuse(400, 'Use letters and numbers for the form field.');
  return { name: text(b.name, 40, 'Name') || old?.name || url.hostname, url: url.href, send: b.send === 'form' ? 'form' : 'file', field, header };
};

export const readBucket = (b: Record<string, unknown>): Bucket => {
  const url = address(b.endpoint, 'The address');
  // Some services show the address with the bucket at its end.
  const [last] = url.pathname.split('/').filter(Boolean);
  const bucket = text(b.bucket, 100, 'Bucket') || last || '';
  if (!/^[a-z0-9][a-z0-9._-]{1,98}$/i.test(bucket)) throw new Refuse(400, 'Bucket is empty, or has signs that no bucket can have.');
  const folder = text(b.folder, 80, 'Folder').replace(/^\/+|\/+$/g, '');
  if (folder && !folder.split('/').every((p) => /^[\w-]+$/.test(p))) throw new Refuse(400, 'Use letters, numbers and dashes for the folder.');
  const region = text(b.region, 40, 'Region') || regionOf(url.origin);
  if (!/^[a-z0-9-]+$/i.test(region)) throw new Refuse(400, 'That region has signs that no region can have.');
  const keyId = text(b.keyId, 200, 'Access key ID', true);
  if (!/^[\w+/=.-]+$/.test(keyId)) throw new Refuse(400, 'That access key ID has signs that none can have.');
  return { name: text(b.name, 40, 'Name') || url.hostname, endpoint: url.origin, region, bucket, folder: folder && `${folder}/`, keyId };
};

/** What an API said about a file. Only a plain yes is a yes. */
export const readVerdict = (said: unknown): { clean: boolean; found?: string } => {
  const r = (typeof said === 'object' && said ? said : {}) as Record<string, any>;
  const clean = [r.clean, r.CleanResult, r.safe].find((v) => typeof v === 'boolean') ?? (/^(clean|ok|safe)$/i.test(r.status) ? true : /^(infected|unsafe|blocked|malicious)$/i.test(r.status) ? false : undefined);
  if (typeof clean !== 'boolean') throw new Error('Its answer had no "clean" with true or false in it.');
  const found = [r.found, r.reason, r.finding, r.FoundViruses?.[0]?.VirusName].find((v) => typeof v === 'string' && v.trim());
  return { clean, ...(!clean && found && { found: String(found).replace(/\s+/g, ' ').trim().slice(0, 120) }) };
};
