import type { Outcome, TurnInput } from './agent.ts';
import { fit, FORM, HELLO, PERSON, TOUR } from './builtin.ts';
import { markOf } from './check.ts';
import { lines } from './lines.ts';
import { quickEnabled, search, words, type Passage } from './text.ts';
import type { Article } from './types.ts';

const thanks = /^(thanks?|thank you|thx|ধন্যবাদ)( so much| a lot)?[!., ]*$/i;
const unsafe = /@|[\p{L}\p{M}]\p{N}|\p{N}[\p{L}\p{M}]|[_=]|[a-z]{20}|\b(key|token|password|secret|bearer|otp|passcode)\b/iu;
const personal = /\b(my|mine|our|name|address|account|phone|email is|i am|i[’']m)\b/i;
const context = /\b(it|its|that|this|those|these|there|here|they|them|same|again|else|instead|then|also|and|or|but|plus|not|no|never|without|except|cannot|neither|nor|unless|if|why|person|someone|agent|staff|operator|manager|talk|speak|connect|support team|anyone|another|more|too|still|yet|ok|okay|cool)\b|\b(do|does|did|is|are|was|were|ca|wo|should|would|could|has|have)n['’]?t\b|এটা|সেটা|ওটা|এটি|এই | এবং | আর | না|মানুষ/i;
const keyFor = (bot: string, text: string) => JSON.stringify([bot, words(text).sort()]);
const fingerprint = (a: Article) => markOf(JSON.stringify([a.title, a.body]));

// Check whole values separately. Splitting into words would let "2.5" match "2" and "5".
const numbers = (text: string) => text.match(/(?<![\p{L}\p{M}\p{N}])[+-]?\p{N}+(?:[.,]\p{N}+)*/gu) ?? [];

const grounded = (reply: string, evidence: string, input: TurnInput) => {
  const source = new Set(words(evidence));
  const terms = new Set(words(reply));
  const extra = [...terms].filter((w) => !source.has(w));
  if (!terms.size || (terms.size - extra.length) / terms.size < 0.8) return false;
  if (extra.length) {
    const visitor = new Set(words(input.text + ' ' + (input.page ? JSON.stringify(input.page) : '')));
    if (extra.some((w) => visitor.has(w))) return false;
  }
  const values = new Set(numbers(evidence));
  return numbers(reply).every((n) => values.has(n));
};

const quote = (p: Passage, terms: string[]) => {
  // A split could have cut a list, a fence or a long paragraph in half.
  if (p.match < 0.999 || !p.article.body.includes(p.text)) return;
  if (/^\s*(?:[-*+]|\d+[.)]|#|~~~|```)|\bstep \d/im.test(p.article.body)) {
    if (p.text !== p.article.body.trim()) return;
    if (!words(p.text).some((w) => terms.includes(w))) return;
    return p.text;
  }
  if (p.text !== p.article.body.trim() && !/[.!?।]$/.test(p.text)) return;
  const sentences = p.text.split(/(?<=[.!?।])\s+/);
  const matches = sentences.filter((s) => {
    const inSentence = new Set(words(s));
    return terms.every((w) => inSentence.has(w));
  });
  return matches.join(' ') || undefined;
};

interface Entry {
  terms: string[];
  text: string;
  sources: [string, string][];
}

// One bounded memory per app. Hints are derived from it so they expire together.
export const quickAnswers = () => {
  let generation = 0;
  const memory = new Map<string, Entry>();
  const forget = (bot: string, text: string) => memory.delete(keyFor(bot, text));

  const invalidate = (id: string) => {
    for (const [key, entry] of memory) if (entry.sources.some(([source]) => source === id)) memory.delete(key);
  };

  const tryAnswer = (input: TurnInput): Outcome | undefined => {
    if (!quickEnabled()) return;
    const { conversation: c, text, store, page } = input;
    if (c.own || input.pin || input.files?.length || c.messages.some((m) => m.files?.length || m.pin)) return;
    const botId = c.botId;
    const out: Outcome = { botId, text: '', notes: [], sourceIds: [], basis: 'chat' };
    if (!c.messages.length && HELLO.test(text)) return { ...out, text: lines(text).hello };
    if (thanks.test(text)) {
      const last = c.messages.findLast((m) => m.from === 'bot');
      if (last && (/[?？؟]/.test(last.text) || last.offer || last.look || last.form || last.confirm || last.guide || last.ticket)) return;
      return { ...out, text: lines(text).welcome };
    }

    const articles = store.list('articles');
    input.articles = articles;
    const live = new Map<string, Article>();
    if (memory.size) for (const a of articles) if (a.live) live.set(a.id, a);
    const marks = new Map<string, string>();
    const hints = new Map<string, Set<string>>();
    for (const [key, entry] of memory) {
      if (entry.sources.some(([id, mark]) => {
        const a = live.get(id);
        if (!a) return true;
        if (!marks.has(id)) marks.set(id, fingerprint(a));
        return marks.get(id) !== mark;
      })) {
        memory.delete(key);
        continue;
      }
      for (const [id] of entry.sources) {
        if (!hints.has(id)) hints.set(id, new Set());
        for (const w of entry.terms) hints.get(id)!.add(w);
      }
    }
    input.hints = hints;
    if (text.length > 160 || text.split(/\s+/).length > 12 || unsafe.test(text) || context.test(text) ||
      PERSON.test(text) || TOUR.test(text) || FORM.test(text) || !/^[\p{L}\p{M} '’]+\??$/u.test(text) ||
      (text.match(/\b(what|when|where|which|who|how)\b/gi)?.length ?? 0) > 1) return;
    if (!/\?$|^(how|what|which|where|when|do|does|can|is|are|will|should|could)\b/i.test(text)) return;
    const terms = [...new Set(words(text))];
    if (!terms.length || store.list('skills').some((s) => s.on && fit(s, text) >= 0.5)) return;

    const key = keyFor(botId, text);
    const hit = memory.get(key);
    if (hit) return { ...out, basis: 'knowledge', text: hit.text, sourceIds: hit.sources.map(([id]) => id) };

    // Earlier turns may contain personal context even when this question doesn't.
    if (!page?.picture && !c.messages.length && !c.ticket && !personal.test(text)) {
      const started = generation;
      input.remember = (answer, sources) => {
        if (started !== generation || !answer.text || !sources.length || answer.botId !== botId || answer.text.length > 3000) return;
        if (unsafe.test(answer.text) || /(?:\p{N}[ ().+-]*){7}/u.test(answer.text)) return;
        const evidence = sources.map((a) => a.title + ' ' + a.body).join(' ');
        if (!grounded(answer.text, evidence, input)) return;
        if (memory.size >= 500) memory.delete(memory.keys().next().value!);
        memory.set(key, { terms, text: answer.text, sources: sources.map((a) => [a.id, fingerprint(a)]) });
      };
    }
    if (terms.length < 2) return;
    const [top, ...rest] = search(articles, text, Infinity);
    if (!top || rest.some((p) => p.article.id !== top.article.id && p.score > top.score * 0.65)) return;
    const reply = quote(top, terms);
    if (reply) return { ...out, text: reply, basis: 'knowledge', sourceIds: [top.article.id] };
  };
  const clear = () => {
    generation++;
    memory.clear();
  };
  return { tryAnswer, forget, invalidate, clear };
};
