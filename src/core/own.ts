// The skills that come with Supportium. They are not files an owner writes: each one
// rests on something only this platform has, such as the second cursor, a team of bots,
// or drafts that wait for the owner. An owner can switch each one off.

import type { Settings } from './types.ts';

export type OwnKey = 'tour' | 'form' | 'explain' | 'stuck' | 'team' | 'brief' | 'record' | 'keep' | 'mend';

export interface OwnSkill {
  key: OwnKey;
  name: string;
  /** Who feels it: people on the website, or the owner. */
  for: 'visitors' | 'owner';
  /** When it happens. */
  when: string;
  /** What it does, for the owner. */
  what: string;
  /** What a model reads. Only for the ones a bot chooses to use. */
  brief?: string;
  /** Works on a page, so a bot that may not show people around cannot use it. */
  guide?: boolean;
  /** Off until the owner switches it on. */
  off?: boolean;
}

export const OWN: OwnSkill[] = [
  {
    key: 'tour', name: 'Show people around', for: 'visitors', guide: true,
    when: 'A visitor asks for a tour, or what they can do on this page.',
    what: 'The bot’s cursor makes a tour of the page the visitor is on, without a walkthrough from you. To choose the stops and the words yourself, add data-supportium-say="Your comment" to the things worth showing.',
    brief: 'When someone wants a tour or asks what they can do here, call guide with three to six stops, in the order a new visitor would use them. Things marked "says" in visitor_page come first, with those words as the comment.',
  },
  {
    key: 'form', name: 'Find what a form is missing', for: 'visitors', guide: true,
    when: 'A form will not go through, and the visitor cannot see why.',
    what: 'The cursor goes to each required field that is still empty or that the page marks as wrong, and says what it needs. It knows that a field is empty or wrong, never what was typed in it.',
    brief: 'When someone cannot send, save or continue, look for items in visitor_page with a problem in round brackets, and call guide with one stop for each. If none has a problem, say that the required fields look filled in.',
  },
  {
    key: 'explain', name: 'Explain what someone points at', for: 'visitors',
    when: 'A visitor points at something on the page and asks what it is.',
    what: 'The bot answers about that one thing, from your articles or from the words you put in data-supportium-say. When it knows nothing about it, you get a draft that names the thing.',
    brief: 'When visitor_pointed_at is there, the question is about that thing. Explain what it is for before anything else.',
  },
  {
    key: 'stuck', name: 'Notice when someone is stuck', for: 'visitors', guide: true, off: true,
    when: 'The same button is pressed again and again, or a form is turned down twice.',
    what: 'A small note beside the chat button offers help, once in a visit. It is noticed in the visitor’s own browser, and nothing is sent unless they accept.',
  },
  {
    key: 'team', name: 'Ask a teammate', for: 'visitors',
    when: 'One question has two parts, and different bots in the group know them.',
    what: 'A bot asks another bot in its group and gives the visitor one answer, so nobody is passed around.',
    brief: 'When only a part of the question belongs to a teammate, call ask_teammate for that part and give the visitor one answer. Hand off only when all of it is theirs.',
  },
  {
    key: 'brief', name: 'Brief the person who takes over', for: 'owner',
    when: 'A visitor asks for a person, or a bot brings one in.',
    what: 'Above the chat you read what they want, what the bots already tried, and where on your site they are.',
  },
  {
    key: 'record', name: 'Learn a path by watching you', for: 'owner', guide: true,
    when: 'You want a walkthrough without typing it.',
    what: 'Open a skill and press Record. Your website opens, you press the things a visitor should press, and each press becomes a stop with a comment.',
  },
  {
    key: 'keep', name: 'Keep a path that worked', for: 'owner', guide: true,
    when: 'A bot found the way by itself.',
    what: 'Its draft can become a skill with one press, so every bot can walk the same path next time.',
  },
  {
    key: 'mend', name: 'Notice a path that broke', for: 'owner', guide: true,
    when: 'Your website changed, and a stop in a walkthrough is not there any more.',
    what: 'When visitors keep getting stuck at the same stop, the bot tells you which skill and which stop to fix.',
  },
];

const byKey = new Map(OWN.map((o) => [o.key, o]));
export const isOwn = (key: string): key is OwnKey => byKey.has(key as OwnKey);

/** Is this skill switched on here? */
export const has = (settings: Pick<Settings, 'own'>, key: OwnKey) => settings.own?.[key] ?? !byKey.get(key)!.off;
