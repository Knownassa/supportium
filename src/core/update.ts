// Which version is the newest, and what changed in it. The list comes from the releases on GitHub.

/** A published version of Supportium. */
export interface Release {
  /** Such as 1.8.0. */
  version: string;
  name: string;
  /** Its page on GitHub. */
  url: string;
  at: string;
  /** What is new, one thing on each line, as plain words. */
  notes: string[];
  /** It closes a hole in the version before it. */
  safety?: boolean;
}

const parts = (v: string) => v.split('.').map(Number);
/** True when a is a later version than b. */
export const newer = (a: string, b: string) => {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

const plain = (s: string) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]*>/g, '').replace(/[*_`~]/g, '').replace(/\s+/g, ' ').trim();
const cut = (s: string) => (s.length > 220 ? `${s.slice(0, 217).trimEnd()}...` : s);

/** Reads GitHub's list strictly. Drafts, tries and anything that is not a plain version stay out. The newest comes first. */
export const readReleases = (raw: unknown): Release[] =>
  (Array.isArray(raw) ? raw : []).slice(0, 50).flatMap((r): Release[] => {
    const version = /^v?(\d{1,4}\.\d{1,4}\.\d{1,4})$/.exec(String(r?.tag_name ?? ''))?.[1];
    if (!version || r.draft !== false || r.prerelease !== false) return [];
    const body = String(r.body ?? '').slice(0, 40_000);
    const url = String(r.html_url ?? '');
    return [{
      version,
      name: plain(String(r.name ?? '')).slice(0, 80) || `Supportium ${version}`,
      url: /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/tag\/[\w.%-]+$/.test(url) ? url : '',
      at: Number.isNaN(Date.parse(r.published_at)) ? '' : new Date(r.published_at).toISOString(),
      notes: [...body.matchAll(/^[-*+]\s+(.+)$/gm)].map((m) => cut(plain(m[1]))).filter(Boolean).slice(0, 8),
      ...(/^#{1,4}\s*security\b/im.test(body) && { safety: true }),
    }];
  }).sort((a, b) => (newer(a.version, b.version) ? -1 : 1));

/** What someone who runs this version should hear about, if anything. A fix for a hole in any version between counts too. */
export const ahead = (list: Release[], current: string): Release | null => {
  const later = list.filter((r) => newer(r.version, current));
  return later.length ? { ...later[0], ...(later.some((r) => r.safety) && { safety: true }) } : null;
};
