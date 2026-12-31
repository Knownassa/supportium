// Search without a vector database: word matching (BM25) over small passages.
// Splitting on Unicode letters and marks keeps Bangla, Hindi and Arabic words whole.

import type { Article } from './types.ts';

const STOP = new Set(
  ('a an and are as at be been but by can could did do does for from get had has have how i if in into is it its ' +
    'just me my no not of on or our please so than that the their them then there these they this to up us was we ' +
    'were what when where which who why will with would you your im ive hi hello hey want need help tell know ' +
    'show find see go make way thing things').split(' '),
);

/** Crude English stemming, enough to match "deliveries" with "delivery". */
const stem = (w: string) => {
  if (!/^[a-z]+$/.test(w) || w.length < 4) return w;
  return w
    .replace(/ies$/, 'y')
    .replace(/(ss|sh|ch|x)es$/, '$1')
    .replace(/([^s])s$/, '$1')
    .replace(/(...)ing$/, '$1')
    .replace(/(...)ed$/, '$1')
    .replace(/(...)e$/, '$1')
    .replace(/([a-z])\1$/, '$1');
};

export const words = (text: string) =>
  (text.toLowerCase().normalize('NFKC').replace(/['’]/g, '').match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
    .filter((w) => !STOP.has(w))
    .map(stem);

/** Overlap between two short texts, 0 to 1. */
export const likeness = (a: string, b: string) => {
  const x = new Set(words(a));
  const y = new Set(words(b));
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return (2 * shared) / (x.size + y.size);
};

/** Share of the words of `part` that also appear in `whole`, 0 to 1. */
export const covered = (part: string, whole: string) => {
  const p = new Set(words(part));
  const w = new Set(words(whole));
  if (!p.size) return 0;
  let shared = 0;
  for (const x of p) if (w.has(x)) shared++;
  return shared / p.size;
};

export interface Passage {
  article: Article;
  text: string;
  score: number;
  /** Share of the question's words this passage (with its title) contains. */
  match: number;
}

/** Splits an article into passages of whole paragraphs, about 700 characters each. */
export const passages = (article: Article) => {
  const out: string[] = [];
  let now = '';
  // A picture says nothing to a search, only its description does.
  for (const para of article.body.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').split(/\n\s*\n/)) {
    const p = para.trim();
    if (!p) continue;
    if (now && now.length + p.length > 700) {
      out.push(now);
      now = '';
    }
    now = now ? `${now}\n\n${p}` : p;
    while (now.length > 1400) {
      const cut = Math.max(now.lastIndexOf('. ', 1200) + 1, now.lastIndexOf('। ', 1200) + 1, 700);
      out.push(now.slice(0, cut).trim());
      now = now.slice(cut).trim();
    }
  }
  if (now) out.push(now);
  return out.length ? out : [article.title];
};

export const quickEnabled = () => typeof process === 'undefined' || process.env.SUPPORTIUM_QUICK !== 'off';

const index = (article: Article) => {
  const title = words(article.title);
  return passages(article).map((text) => {
    const body = words(text);
    const count = new Map<string, number>();
    for (const w of title) count.set(w, (count.get(w) ?? 0) + 3);
    for (const w of body) count.set(w, (count.get(w) ?? 0) + 1);
    return { text, count, length: body.length + title.length * 3 };
  });
};

// Stores return fresh copies, including after a change to the usage counter.
const cache = new Map<string, { title: string; body: string; docs: ReturnType<typeof index> }>();
const indexed = (article: Article) => {
  const { id, title, body } = article;
  const old = cache.get(id);
  if (old && old.title === title && old.body === body) return old.docs;
  const docs = index(article);
  if (!old && cache.size >= 4096) cache.delete(cache.keys().next().value!);
  cache.set(id, { title, body, docs });
  return docs;
};

export const search = (articles: Article[], query: string, limit = 5, hints?: Map<string, Set<string>>): Passage[] => {
  const q = [...new Set(words(query))];
  if (!q.length) return [];
  const prepare = quickEnabled() ? indexed : index;
  const docs = articles.filter((a) => a.live).flatMap((article) =>
    prepare(article).map((d) => ({ ...d, article })),
  );
  if (!docs.length) return [];
  const average = docs.reduce((n, d) => n + d.length, 0) / docs.length;
  const idf = new Map(
    q.map((w) => {
      const n = docs.filter((d) => d.count.has(w)).length;
      return [w, Math.log(1 + (docs.length - n + 0.5) / (n + 0.5))];
    }),
  );
  const total = [...idf.values()].reduce((a, b) => a + b, 0) || 1;
  return docs
    .map((d) => {
      let score = 0;
      let match = 0;
      for (const w of q) {
        const f = d.count.get(w) ?? 0;
        if (!f) {
          if (hints?.get(d.article.id)?.has(w)) score += 0.15;
          continue;
        }
        const rare = idf.get(w)!;
        score += (rare * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * d.length) / average));
        match += rare;
      }
      return { article: d.article, text: d.text, score, match: match / total };
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
};

/** Removes the most common personal details before a chat becomes a draft article. */
export const scrub = (text: string) =>
  text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/(?:\+?\d[\s().-]?){9,}\d/g, '[number]');

export const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
