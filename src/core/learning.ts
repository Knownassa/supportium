// The part that makes the knowledge base grow. Whenever a bot answers from
// anywhere other than the knowledge base, the owner gets a ready draft.

import { newId, type Store } from './store.ts';
import { clip, likeness, scrub } from './text.ts';
import type { Article, Basis, Id, Suggestion } from './types.ts';

export interface Learned {
  kind: Suggestion['kind'];
  question: string;
  title?: string;
  body?: string;
  basis: Suggestion['basis'];
  botId: Id;
  conversationId: Id;
}

const same = (a: string, b: string) => likeness(a, b) >= 0.6;

export const learn = (store: Store, now: string, found: Learned): Suggestion => {
  const question = clip(scrub(found.question.trim()), 200);
  const body = scrub((found.body ?? '').trim());
  const title = clip(scrub((found.title || question).trim()), 120);
  const open = store
    .list('suggestions')
    .find((s) => s.status === 'open' && (same(s.question, question) || same(s.title, title)));
  if (open) {
    open.asked++;
    if (!open.conversationIds.includes(found.conversationId)) open.conversationIds.push(found.conversationId);
    // An answer beats a gap, and a person's answer beats a bot's.
    if (found.kind === 'answer' && (open.kind === 'gap' || found.basis === 'person')) {
      Object.assign(open, { kind: 'answer', body, title, basis: found.basis });
    }
    open.updatedAt = now;
    return store.put('suggestions', open);
  }
  return store.put('suggestions', {
    id: newId('sug'),
    kind: found.kind,
    question,
    title,
    body,
    basis: found.basis,
    botId: found.botId,
    asked: 1,
    confirmed: 0,
    conversationIds: [found.conversationId],
    status: 'open',
    createdAt: now,
    updatedAt: now,
  });
};

/** The visitor said whether it worked. */
export const confirmLearned = (store: Store, id: Id, helped: boolean, now: string) => {
  const s = store.get('suggestions', id);
  if (!s || s.status !== 'open') return;
  s.confirmed += helped ? 1 : -1;
  s.updatedAt = now;
  store.put('suggestions', s);
};

/** The owner approved a draft: it becomes a live article. */
export const addToKnowledge = (store: Store, id: Id, edit: { title?: string; body?: string }, now: string) => {
  const s = store.get('suggestions', id);
  if (!s || s.status !== 'open') return null;
  const title = (edit.title ?? s.title).trim();
  const body = (edit.body ?? s.body).trim();
  if (!title || !body) return null;
  const article: Article = {
    id: newId('art'),
    title,
    // Visitors' own wording stays searchable, so the next person who asks the same way finds it.
    body: likeness(title, s.question) >= 0.6 ? body : `${body}\n\nAlso asked as: ${s.question}`,
    url: '',
    source: 'learned',
    live: true,
    used: 0,
    createdAt: now,
    updatedAt: now,
  };
  store.put('articles', article);
  store.put('suggestions', { ...s, title, body, status: 'added', articleId: article.id, updatedAt: now });
  return article;
};

/** The owner taught a bot something: a draft that asked for the same thing is done. */
export const closeTaught = (store: Store, article: Article, now: string) => {
  for (const s of store.list('suggestions'))
    if (s.status === 'open' && (same(s.question, article.title) || same(s.title, article.title)))
      store.put('suggestions', { ...s, status: 'added', articleId: article.id, updatedAt: now });
};

export const needsLearning = (basis: Basis) => basis === 'page' || basis === 'general' || basis === 'none';
