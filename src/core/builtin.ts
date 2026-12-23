// The brain a bot uses when no AI model is connected, or when the daily limit is
// reached. It quotes the knowledge base, runs walkthroughs and forms, and points at
// things on the page. It never makes anything up, because it cannot write.

import { botSkills, team, type Outcome, type TurnInput } from './agent.ts';
import { covered, likeness, search, words } from './text.ts';
import type { PageItem, Skill } from './types.ts';

const HELLO = /^\s*(hi+|hey+|hello+|yo|salam|assalamu ?alaikum|good (morning|afternoon|evening)|হাই|হ্যালো|সালাম|আসসালামু আলাইকুম)[\s!.,?]*$/i;
const THANKS = /^\s*(thanks?|thank you|thx|great|perfect|ok(ay)?|cool|ধন্যবাদ)( so much| a lot| you)?[\s!.,]*$/i;
const PERSON = /\b(human|real person|a person|someone real|talk to (a |an )?(person|human|agent|someone)|support agent|representative)\b|মানুষের সাথে/i;

const fit = (skill: Skill, question: string) => {
  const about = `${skill.name} ${skill.when}`;
  return covered(question, about) * 0.7 + covered(skill.name, question) * 0.3;
};

const onPage = (items: PageItem[], question: string) => {
  const asked = new Set(words(question));
  return items
    .map((item) => ({ item, label: words(item.label) }))
    .filter(({ label }) => label.length > 0 && label.length <= 6 && label.every((w) => asked.has(w)))
    .sort((a, b) => b.label.length - a.label.length)[0]?.item;
};

export const runBuiltin = (input: TurnInput): Outcome => {
  const { store, conversation, text, page } = input;
  const { members } = team(store, conversation);
  const out: Outcome = { text: '', basis: 'chat', botId: conversation.botId, sourceIds: [], notes: [] };
  let bot = store.get('bots', out.botId);
  if (!bot) throw new Error('This bot no longer exists.');

  if (HELLO.test(text)) return { ...out, text: 'Hello! What can I help you with?' };
  if (THANKS.test(text)) return { ...out, text: 'Glad to help. Ask me anything else.' };
  if (PERSON.test(text))
    return { ...out, basis: 'none', wantsPerson: true, text: 'I have asked a person from the team to join. They will reply right here.' };

  const question = input.pin ? `${text} ${input.pin.label}` : text;

  // In a group, the best-fitting bot takes over.
  const best = members
    .map((b) => ({
      b,
      score:
        likeness(question, `${b.name} ${b.role}`) +
        (b.skillIds.length ? Math.max(0, ...botSkills(store, b).map((s) => fit(s, question))) * 0.8 : 0),
    }))
    .sort((a, b) => b.score - a.score)[0];
  if (best && best.b.id !== bot.id && best.score >= 0.25) {
    out.notes.push(`${bot.name} passed this to ${best.b.name}`);
    bot = best.b;
    out.botId = bot.id;
  }

  const skill = botSkills(store, bot)
    .map((s) => ({ s, score: fit(s, question) }))
    .filter((x) => x.score >= 0.5)
    .sort((a, b) => b.score - a.score)[0]?.s;
  const top = search(store.list('articles'), question, 1)[0];
  const known = top && top.match >= 0.55 ? top : undefined;

  if (skill) {
    if (skill.walkthrough.length && bot.guide) out.guide = { goal: skill.name, steps: skill.walkthrough, start: !known };
    if (skill.form.length) out.formSkillId = skill.id;
  }
  if (known) return { ...out, basis: 'knowledge', text: known.text, sourceIds: [known.article.id] };
  if (skill && (out.guide || out.formSkillId || skill.steps))
    return {
      ...out,
      basis: 'skill',
      text: out.guide ? 'Follow my cursor, I will show you.' : out.formSkillId ? 'Fill this in and the team will take it from here.' : skill.steps,
    };

  const item = bot.guide && page ? onPage(page.items, question) : undefined;
  if (item && page) {
    const where = page.headings[0] || page.title;
    return {
      ...out,
      basis: 'page',
      text: `That is right here on this page. Follow my cursor to “${item.label}”.`,
      guide: { goal: question, steps: [{ target: `${item.ref}|${item.label}`, say: `Here it is. Press “${item.label}”.` }], start: true },
      draft: { question, title: question, body: `Open ${where} and press “${item.label}”.` },
    };
  }
  return {
    ...out,
    basis: 'none',
    text: 'I do not have an answer to that yet. I have noted it for the team. Would you like a person to help?',
    draft: { question, title: question, body: '' },
  };
};
