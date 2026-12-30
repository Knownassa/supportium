// The brain a bot uses when no AI model is connected, or when the daily limit is
// reached. It quotes the knowledge base, runs walkthroughs and forms, and points at
// things on the page. It never makes anything up, because it cannot write.

import type { Outcome, TurnInput } from './agent.ts';
import { stepsInWords, upTo } from './careful.ts';
import { botSkills, mainBot, team } from './crew.ts';
import { lines } from './lines.ts';
import { wish } from './maker.ts';
import { has } from './own.ts';
import { clip, covered, likeness, search, words } from './text.ts';
import type { Article, Bot, PageItem, PageMap, Skill, WalkStep } from './types.ts';

export const HELLO = /^\s*(hi+|hey+|hello+|yo|salam|assalamu ?alaikum|good (morning|afternoon|evening)|হাই|হ্যালো|সালাম|আসসালামু আলাইকুম)[\s!.,?]*$/i;
const THANKS = /^\s*(thanks?|thank you|thx|great|perfect|ok(ay)?|cool|ধন্যবাদ)( so much| a lot| you)?[\s!.,]*$/i;
export const PERSON = /\b(human|real person|a person|someone real|talk to (a |an )?(person|human|agent|someone)|support agent|representative)\b|মানুষের সাথে|কারো সাথে কথা/i;
export const TOUR = /\b(show|walk|take) me (around|round|through)\b|\btour\b|\blook around\b|\bwhat can i do (here|on this)|\bhow does this (page|site) work|ঘুরে দেখ|ঘুরিয়ে দেখ|এখানে কী করা যায়|এখানে কি করা যায়/i;
export const FORM =
  /\bwhat('?s| is| am i| did i)? ?(missing|wrong|miss)\b|\b(can'?t|cannot|can not|won'?t|will not|doesn'?t|does not|unable to|not able to)\b.{0,24}\b(submit|continue|go through|check ?out|save|send|finish)\b|\bcheck (this|the|my) form\b|\b(error|problem|stuck) (on|in|with) (this|the|my) form\b|\bform\b.{0,20}\b(not work|stuck|error)|ফর্ম.{0,20}(হচ্ছে না|যাচ্ছে না|সমস্যা|আটকে)|(সাবমিট|সেভ) (হচ্ছে|করতে পারছি|করা যাচ্ছে) না|কী বাকি|কি বাকি/i;
/** Asking about the thing itself, with nothing else to go on. */
const WHAT = /^\W*(what('?s| is| does| are)?|explain|tell me about|help( me)? with)?\W*(this|that|it|these|those)?\W*(for|do|does|mean|button|thing|here)?\W*$|^\W*(এটা|এইটা|ওটা)?\s*(কী|কি)(সের জন্য)?\s*(কাজ করে|করে)?\W*$/i;

export const fit = (skill: Skill, question: string) => {
  const about = `${skill.name} ${skill.when}`;
  return covered(question, about) * 0.7 + covered(skill.name, question) * 0.3;
};

/** `ours` are the names of the bot and of the site. Naming them in a question is not asking for a button. */
const onPage = (items: PageItem[], question: string, ours: string[]) => {
  const asked = new Set(words(question));
  const names = new Set(ours.map((n) => words(n).join(' ')));
  return items
    .map((item) => ({ item, label: words(item.label) }))
    .filter(({ label }) => label.length > 0 && label.length <= 6 && label.every((w) => asked.has(w)) && !names.has(label.join(' ')))
    .sort((a, b) => b.label.length - a.label.length)[0]?.item;
};

/** Splits "How long is delivery, and can I cancel?" into its questions. */
const parts = (question: string) =>
  question
    .split(/[?;\n।]+|,?\s+(?:and|also|plus)\s+|\s+(?:এবং|আর)\s+/i)
    .map((p) => p.trim())
    .filter((p) => words(p).length > 0);

/** An article that has most of the words of a question, but not nearly all of them, may be about something else. */
const CERTAIN = 0.75;
const known = (articles: Article[], question: string) => {
  const top = search(articles, question, 1)[0];
  return top && top.match >= 0.55 ? top : undefined;
};

/** The one sentence of an article that says what a thing on the page is for. */
const about = (articles: Article[], label: string) => {
  const p = known(articles, label);
  return p && covered(label, p.article.title) >= 0.5 ? clip(p.text.split(/(?<=[.!?।])\s|\n/)[0], 200) : '';
};

const at = (item: PageItem, say: string): WalkStep => ({ target: `${item.ref}|${item.label}`, say });

/** A tour of the page as it is now: the website's own comments first, then its menu. */
const tourOf = (page: PageMap, articles: Article[], opens: (label: string) => string) => {
  const free = page.items.filter((i) => !i.careful);
  const told = free.filter((i) => i.says);
  const menu = free.filter((i) => i.menu && !i.says);
  const rest = free.filter((i) => i.role === 'button' && !i.menu && !i.says);
  const stops = told.length > 1 ? told : [...told, ...menu.slice(0, 4), ...rest.slice(0, 2)];
  return stops.slice(0, 6).map((i) => at(i, i.says || about(articles, i.label) || opens(i.label)));
};

export const runBuiltin = (input: TurnInput): Outcome => {
  const { store, settings, conversation, text, page, pin } = input;
  const members = team(store, conversation);
  const say = lines(text);
  const out: Outcome = { text: '', basis: 'chat', botId: conversation.botId, sourceIds: [], notes: [] };
  let bot = store.get('bots', out.botId);
  if (!bot) throw new Error('This bot no longer exists.');
  /** May this bot use its cursor, and is there anything to point at? */
  const guides = () => bot!.guide && !input.alone;

  // The owner may want a new bot, or one that works another way.
  const wanted = conversation.own && members[0]?.id === mainBot(store)?.id ? wish(store, text) : null;
  if (wanted) return { ...out, ...wanted };

  if (HELLO.test(text)) return { ...out, text: say.hello };
  if (THANKS.test(text)) return { ...out, text: say.welcome };
  if (PERSON.test(text)) return { ...out, basis: 'none', wantsPerson: true, text: say.person };

  const articles = store.list('articles');
  const question = pin ? `${text} ${pin.label}` : text;

  // The bot whose job it is takes over.
  const fits = (b: Bot, asked: string) =>
    likeness(asked, `${b.name} ${b.role}`) +
    (b.skillIds.length ? Math.max(0, ...botSkills(store, b).map((s) => fit(s, asked))) * 0.8 : 0);
  const bestFor = (asked: string) => {
    const best = members.map((b) => ({ b, score: fits(b, asked) })).sort((a, b) => b.score - a.score)[0];
    return best && best.score >= 0.25 ? best.b : undefined;
  };

  // Asking about the thing itself: what the website says about it, or an article.
  if (pin && WHAT.test(text) && has(settings, 'explain')) {
    const p = known(articles, pin.label);
    if (pin.says) return { ...out, basis: 'page', text: pin.says };
    if (p) return { ...out, basis: 'knowledge', text: p.text, sourceIds: [p.article.id] };
    return { ...out, basis: 'none', text: say.thing(pin.label), draft: { question: `What is “${pin.label}” for?`, title: `What “${pin.label}” is for`, body: '' } };
  }

  // Two questions in one: the bots answer their own part, and the visitor gets one reply.
  const asked = pin ? [] : parts(text);
  if (asked.length > 1 && asked.length < 4 && has(settings, 'team')) {
    const found = asked.map((q) => ({ q, p: known(articles, q) }));
    if (found.every((f) => f.p) && new Set(found.map((f) => f.p!.article.id)).size === found.length) {
      const helpers = new Set(found.map((f) => bestFor(f.q)).filter((b): b is Bot => !!b && b.id !== bot!.id));
      return {
        ...out,
        basis: 'knowledge',
        text: found.map((f) => `**${f.p!.article.title}**\n${f.p!.text}`).join('\n\n'),
        sourceIds: found.map((f) => f.p!.article.id),
        ...(found.some((f) => f.p!.match < CERTAIN) ? { offer: { why: 'unsure' } } : {}),
        notes: [...helpers].map((b) => say.consulted(bot!.name, b.name)),
      };
    }
  }

  const best = bestFor(question);
  if (best && best.id !== bot.id) {
    out.notes.push(say.passed(bot.name, best.name));
    bot = best;
    out.botId = bot.id;
  }

  const skill = botSkills(store, bot)
    .map((s) => ({ s, score: fit(s, question) }))
    .filter((x) => x.score >= 0.5)
    .sort((a, b) => b.score - a.score)[0]?.s;

  // Supportium's own skills step in where the owner wrote none for this.
  if (!skill && page && guides() && !pin) {
    if (FORM.test(text) && has(settings, 'form') && page.items.some((i) => i.problem || i.role === 'field' || i.role === 'menu')) {
      const open = page.items.filter((i) => i.problem && !i.careful).slice(0, 6);
      if (open.length) return { ...out, basis: 'skill', text: say.fix(open.length), guide: { goal: say.fixGoal, steps: open.map((i) => at(i, say.problem[i.problem!])), start: true } };
      // Only when the question is plainly about the form: "I can't find where to save" is not.
      if (/\bform\b|submit|missing|ফর্ম|সাবমিট|বাকি/i.test(text)) return { ...out, basis: 'skill', text: say.fine };
    }
    if (TOUR.test(text) && has(settings, 'tour')) {
      const steps = tourOf(page, articles, say.opens);
      if (steps.length > 1) return { ...out, basis: 'skill', text: say.tour, guide: { goal: say.tourGoal, steps, start: true } };
    }
  }

  // A tour of nothing is not a gap in the knowledge base.
  if (!skill && input.alone && TOUR.test(text)) return { ...out, text: say.alone };

  const answer = known(articles, question);
  const ours = [bot.name, page?.title ?? '', (page?.title ?? '').split(/\s+[|–—·-]\s+/).at(-1)!];
  // Something on this page that they ask about, and that no cursor should point at.
  const held = guides() && page ? onPage(page.items.filter((i) => i.careful), question, ours) : undefined;
  let told = '';
  if (held) out.offer = { why: 'careful', thing: held.label };
  if (skill) {
    const { steps, stop } = upTo(skill.walkthrough, page);
    if (!guides()) told = stepsInWords(steps);
    if (steps.length && guides()) out.guide = { goal: skill.name, steps, start: !answer, skillId: skill.id };
    if (stop && (guides() || told)) out.offer = { why: 'careful', thing: stop };
    if (skill.form.length) out.formSkillId = skill.id;
  }
  if (answer) {
    const close = answer.match < CERTAIN && !skill;
    return { ...out, basis: 'knowledge', text: close ? `${say.close}\n\n${answer.text}` : answer.text, sourceIds: [answer.article.id], ...(close ? { offer: out.offer ?? { why: 'unsure' }, draft: { question, title: question, body: '' } } : {}) };
  }
  if (skill && (out.guide || out.formSkillId || told || skill.steps))
    return { ...out, basis: 'skill', text: out.guide ? say.follow : out.formSkillId ? say.form : told || skill.steps };
  if (out.offer?.thing) return { ...out, basis: 'page', text: say.careful(out.offer.thing) };

  const item = guides() && page ? onPage(page.items, question, ours) : undefined;
  if (item && page) {
    const where = page.headings[0] || page.title;
    return {
      ...out,
      basis: 'page',
      text: say.here(item.label),
      guide: { goal: question, steps: [at(item, item.says || say.press(item.label))], start: true },
      draft: { question, title: question, body: `Open ${where} and press “${item.label}”.` },
    };
  }
  return { ...out, basis: 'none', text: say.unknown, draft: { question, title: question, body: '' } };
};
