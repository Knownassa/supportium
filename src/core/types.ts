// Everything Supportium stores is one of these plain JSON shapes.

import type { Hours } from './hours.ts';
import type { OwnKey } from './own.ts';
import type { Release } from './update.ts';

export type Id = string;

/** How far a bot may go when the knowledge base has no answer. */
export type Beyond = 'never' | 'careful';

export interface Bot {
  id: Id;
  name: string;
  /** One line: what this bot is for. The main bot goes by it when it brings one in. */
  role: string;
  instructions: string;
  color: string;
  welcome: string;
  quickReplies: string[];
  beyond: Beyond;
  /** May point at things on the page with the second cursor. */
  guide: boolean;
  /** Skill ids this bot can use. Empty means every skill, unless the owner picks them one by one. */
  skillIds: Id[];
  /** Only the skills in skillIds, even when that is none. */
  picks?: boolean;
  /** The main bot does not bring this one in. */
  off?: boolean;
  /** A model of its own. Without one it uses the same as the others. */
  model?: ModelPick | null;
  /** The people who get its tickets. Empty means everyone. */
  teamId?: Id;
  createdAt: string;
  updatedAt: string;
}

/** How a model is reached. The last three run on the owner's own subscription. */
export type Kind = 'anthropic' | 'openai' | 'chatgpt' | 'codex' | 'claude-code';

export interface Connection {
  id: Id;
  kind: Kind;
  name: string;
  /** Empty for the provider's usual address. */
  baseUrl: string;
  /** The key itself is kept encrypted, and never comes back out. */
  hasKey: boolean;
}

/** One model of one connection. An empty model means the one the connection picks itself. */
export interface ModelPick {
  on: Id;
  model: string;
}

export interface Models {
  connections: Connection[];
  /** Answers visitors. */
  main: ModelPick | null;
  /** Steps in when the first one fails. */
  backup: ModelPick | null;
  /** Answers the owner in the dashboard. Without one, the same as visitors get. */
  desk: ModelPick | null;
}

/** Bots that worked together before 1.6. Now one main bot brings in the others, and a script that names a group still works. */
export interface Group {
  id: Id;
  name: string;
  /** The bot that greets the visitor and passes work on. */
  leadId: Id;
  /** The people who get its tickets, unless the bot that answers has a team of its own. */
  teamId?: Id;
  memberIds: Id[];
  createdAt: string;
  updatedAt: string;
}

/** A bot the main bot wrote for the owner, waiting for their word. */
export interface Idea {
  /** The bot it changes. Without one, it is a new bot. */
  botId?: Id;
  name: string;
  role: string;
  instructions: string;
  welcome: string;
  color: string;
  /** null leaves the skills as they are. */
  skillIds: Id[] | null;
  state: 'asking' | 'yes' | 'no';
}

export interface WalkStep {
  /** Visible label of the thing to point at, a CSS selector, or a page ref such as e12. */
  target: string;
  /** The comment left next to it. */
  say: string;
}

export interface FormField {
  name: string;
  label: string;
  type: 'text' | 'email' | 'number' | 'long';
  required: boolean;
}

export interface SkillAction {
  method: 'GET' | 'POST';
  /** May contain {param} placeholders. */
  url: string;
  params: { name: string; about: string }[];
  /** Ask the visitor before it runs. */
  confirm: boolean;
}

export interface Skill {
  id: Id;
  name: string;
  /** When a bot should reach for it. */
  when: string;
  /** What to do, written the way you would brief a new teammate. */
  steps: string;
  walkthrough: WalkStep[];
  form: FormField[];
  action: SkillAction | null;
  on: boolean;
  /** Stops that visitors could not find on the page, and how often. */
  lost?: { target: string; times: number; page: string; at: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface Article {
  id: Id;
  title: string;
  body: string;
  url: string;
  source: 'written' | 'imported' | 'learned';
  /** For a web page: when it was read, and a mark of what it said then, to see whether the owner changed it since. */
  read?: { at: string; mark: string };
  live: boolean;
  /** Anyone can read it in the help center. */
  public?: boolean;
  /** One line under the title in the help center. */
  about?: string;
  /** Where it stands in the help center. */
  collectionId?: Id;
  /** What readers said to "Did this help?". */
  votes?: { yes: number; no: number };
  /** Times a bot has answered from it. */
  used: number;
  createdAt: string;
  updatedAt: string;
}

/** Articles that belong together. */
export interface Collection {
  id: Id;
  name: string;
  about: string;
  /** The first one is on top. */
  order: number;
  createdAt: string;
  updatedAt: string;
}

/** A picture inside an article. */
export interface Media {
  id: Id;
  type: string;
  /** base64 */
  data: string;
  createdAt: string;
}

/** What an answer rested on. */
export type Basis =
  | 'knowledge' // an article
  | 'skill' // a skill the owner wrote
  | 'page' // what was on the visitor's page
  | 'general' // the model's own general knowledge
  | 'none' // nothing: the bot could not answer
  | 'chat'; // greetings and small talk

export interface Pin {
  label: string;
  role: string;
  /** What the website itself says about this thing. */
  says?: string;
}

export interface GuideCard {
  goal: string;
  steps: WalkStep[];
  /** Begin at once. Otherwise the visitor gets a "Show me" button. */
  start: boolean;
  state: 'offered' | 'done';
  /** The skill whose walkthrough this is. */
  skillId?: Id;
}

/** Someone who can talk to visitors: the owner, a teammate with a login, or a colleague who answers from Slack. */
export interface Person {
  id: Id;
  /** What visitors see. */
  name: string;
  /** Their job, such as Customer care. Visitors see it under the name. */
  position?: string;
  role: 'owner' | 'agent' | 'slack';
  color: string;
  /** A small picture as a data: address. Empty shows the first letters of the name. */
  photo: string;
  /** What a teammate logs in with. Visitors never see it. */
  email?: string;
  /** Their id in Slack. */
  slack?: string;
  /** Has a link, and has not used it yet. */
  invited?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** People who answer the same kind of question. */
export interface Team {
  id: Id;
  name: string;
  color: string;
  memberIds: Id[];
  /** A channel of its own. Without one, its tickets go to the usual channel. */
  slack?: { channel: string; name: string };
  createdAt: string;
  updatedAt: string;
}

/** What a visitor fills in to reach a person. */
export interface Ticket {
  number: number;
  about: string;
  name: string;
  email: string;
  at: string;
}

/** Why a person is offered under an answer: the bot is not certain of it, or the next press deletes or cancels something. */
export interface Offer { why: 'unsure' | 'careful'; /** What the cursor stays away from. */ thing?: string }

export interface Message {
  id: Id;
  from: 'visitor' | 'bot' | 'person' | 'note';
  botId?: Id;
  /** Who wrote it, or who a note is about. */
  personId?: Id;
  /** The main bot proposes a bot to the owner. */
  idea?: Idea;
  /** The bot asks the visitor to fill in a ticket here. */
  ticket?: 'asking' | 'sent';
  text: string;
  at: string;
  basis?: Basis;
  sources?: { id: Id; title: string; url: string }[];
  /** Something the visitor pointed at when they asked. */
  pin?: Pin;
  guide?: GuideCard;
  form?: { skillId: Id; name: string; fields: FormField[]; sent: boolean };
  confirm?: { skillId: Id; name: string; input: Record<string, string>; state: 'asking' | 'yes' | 'no' };
  /** The bot answered, and offers a person as well. */
  offer?: Offer;
  /** Written by an AI model, so it counts toward the daily limit. */
  ai?: boolean;
  /** Written on the owner's own subscription, which has its own limits. */
  plan?: boolean;
  helped?: boolean;
  suggestionId?: Id;
  files?: Attached[];
  /** Asks the visitor to share a picture of their screen. */
  look?: { state: 'asking' | 'yes' | 'no'; by: 'bot' | 'person' };
  /** The visitor agreed to share what is in it. */
  shared?: boolean;
  /** The visitor had left, so this went to their email. */
  mailed?: boolean;
}

/** A note beside a chat, for the team. It is kept apart from the messages, so that it cannot reach the visitor. */
export interface Jot {
  id: Id;
  personId: Id;
  text: string;
  at: string;
  /** People who are named in it. */
  for?: Id[];
}

/** What a visitor said when they were asked to share something. */
export interface Consent {
  id: Id;
  at: string;
  /** Empty once the chat is deleted. */
  conversationId: Id;
  visitor: string;
  /** A picture of the page that was asked for, or a screenshot they took themselves. */
  what: 'screen' | 'screenshot';
  answer: 'yes' | 'no' | 'always' | 'stopped';
  /** The bot or person who asked. Empty when nobody did. */
  by: string;
  page: string;
  fileId?: Id;
}

/** Words that someone on the team sends again and again. */
export interface Saved {
  id: Id;
  /** What it is found by. */
  name: string;
  /** May hold {name}, {me}, {company} and {ticket}. */
  text: string;
  by: Id;
  used: number;
  createdAt: string;
  updatedAt: string;
}

export interface Snooze {
  until: string;
  /** Who put it aside. */
  by: Id;
  at: string;
  /** When it came back. Until then it is out of everyone's way. */
  woke?: string;
  why?: 'reply' | 'time' | 'person';
}

export interface Conversation {
  id: Id;
  /** What the visitor opened: main, or a bot or group that an older script names. */
  door: Id;
  /** The bot answering now. */
  botId: Id;
  token: string;
  visitor: string;
  status: 'bot' | 'waiting' | 'person' | 'solved';
  page: string;
  messages: Message[];
  /** What the visitor said about their screen: share it whenever a bot asks, or not at all. */
  look?: 'always' | 'no';
  /** Notes of the team. Visitors never get them. */
  jots?: Jot[];
  /** Made when the visitor asks for a person. It stays the same when they ask again. */
  ticket?: Ticket;
  /** When its ticket ran out without a message. It opens again when the visitor writes. */
  expired?: string;
  /** Put aside until a day. It comes back by itself, or as soon as the visitor writes. */
  snooze?: Snooze;
  /** Who is, or was last, in charge of this chat. */
  personId?: Id;
  /** The team whose ticket this is. */
  teamId?: Id;
  /** Where this ticket stands in Slack. */
  slack?: { channel: string; ts: string };
  /** Two sentences from the bot for the person who takes over. */
  brief?: string;
  /** The owner's own chat with a bot. Kept out of visitors, reports and drafts. */
  own?: boolean;
  /** Tokens that answering in this chat took, of every model together. */
  used?: { in: number; out: number; read: number; write: number };
  createdAt: string;
  updatedAt: string;
}

export type FileKind = 'picture' | 'voice' | 'document' | 'text';

/** A file in a chat. What is in it is kept elsewhere, and only after it was checked. */
export interface Attached {
  id: Id;
  kind: FileKind;
  name: string;
  /** Such as image/png. It comes from the bytes, not from the sender. */
  type: string;
  size: number;
  width?: number;
  height?: number;
  /** How long a voice message is, in seconds. */
  secs?: number;
  /** A voice message as text. */
  words?: string;
  /** Its checksum (SHA-256), as it is kept here. */
  sum?: string;
}
export interface ChatFile extends Attached {
  conversationId: Id;
  /** Sent by the visitor, or by someone on the team. */
  by: 'visitor' | 'person';
  /** It is on a message. Files that nobody sends are thrown away after a day. */
  sent: boolean;
  /** Who looked: the built-in checks, or a virus scanner as well. */
  scanned: 'built-in' | 'scanner';
  /** The checksum of the file as it came. Only when cleaning it changed it. */
  was?: string;
  /** It is in the owner's own storage. Without this, it lies beside the database. */
  away?: boolean;
  createdAt: string;
}
/** A file that was turned away. The file itself is not kept. */
export interface Stopped {
  id: Id;
  name: string;
  why: string;
  conversationId: Id;
  by: 'visitor' | 'person';
  /** The checksum of what came. */
  sum?: string;
  createdAt: string;
}
/** A file that the owner never wants to see again, by its checksum. */
export interface Blocked {
  sum: string;
  name: string;
  at: string;
}

export interface Suggestion {
  id: Id;
  /** answer: solved without the knowledge base. gap: nobody had the answer. */
  kind: 'answer' | 'gap';
  question: string;
  title: string;
  body: string;
  basis: Basis | 'person';
  botId: Id;
  /** Times visitors asked this. */
  asked: number;
  /** Visitors who said it solved their problem, minus those who said it did not. */
  confirmed: number;
  conversationIds: Id[];
  /** The way the bot showed, when it found one on the page. It can become a skill. */
  steps?: WalkStep[];
  status: 'open' | 'added' | 'dismissed';
  articleId?: Id;
  skillId?: Id;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  id: 'settings';
  company: string;
  /** A few lines every bot should know about the business. */
  about: string;
  /** Websites allowed to show the chat. */
  origins: string[];
  theme: 'auto' | 'light' | 'dark';
  models: Models;
  /** Most AI replies in one day. Protects the owner's bill. */
  dailyLimit: number;
  /** Supportium's own skills the owner switched on or off. The rest are as they come. */
  own?: Partial<Record<OwnKey, boolean>>;
  /** Tell the owner in Slack, Discord or elsewhere when a visitor waits. The address itself is kept encrypted. */
  notify?: { on: boolean; link: string };
  /** Visitors fill in a ticket before a person joins. When it is off, they wait at once. */
  asks?: boolean;
  /** When someone from the team is there. Without it, nobody says. */
  hours?: Hours;
  /** The number of the newest ticket. */
  tickets?: number;
  /** A ticket closes after this many days without a message. 0 or nothing keeps it open. */
  ticketDays?: number;
  /** The bot that opens every chat. */
  mainId?: Id;
  /** Tickets go to this Slack channel, and replies there go to the visitor. The keys are kept encrypted. */
  slack?: { channel: string; name: string; team: string; /** Only people on the team can answer from there. */ only?: boolean };
  /** The owner's own mail service. The password is kept encrypted. */
  mail?: Mail;
  /** The public help center, made from the articles that are marked as public. */
  help?: Help;
  /** Bots may look at a picture of the visitor's page. */
  eyes?: boolean;
  /** The page gets a little smaller while a bot guides, so that the frame covers nothing. On unless switched off. */
  shrink?: boolean;
  /** What can be sent in a chat. All of it unless switched off, but documents only with a virus scanner. */
  files?: { pictures: boolean; voice: boolean; documents: boolean };
  /** An API of the owner's own that looks at every file. Its key is kept encrypted. */
  guard?: Guard;
  /** Storage of the owner's own for the files of chats. Its secret is kept encrypted. */
  bucket?: Bucket;
  /** Writes voice messages down, so that bots can answer them. */
  hears?: ModelPick | null;
  /** The business's own look, on its help center and its dashboard. */
  brand?: Brand;
  /** Delete a chat this many days after its last message. 0 keeps every chat. */
  keepDays?: number;
  /** What each model costs, by its id. */
  prices?: Record<string, Price>;
  /** Where the owner is in the first steps. A Supportium from before 1.2 has none, and is not asked. */
  onboarding?: { step: number; done: boolean; hidden?: boolean };
  /** Files that nobody can send or open here. */
  blocked?: Blocked[];
  /** Looking for a newer Supportium. On unless switched off. */
  updates?: { off?: boolean; /** When it looked last. */ at?: string; found?: Release | null; /** The version that the owner does not want to hear about. */ hidden?: string; /** The version that a notice went out for. */ told?: string };
  /** The last website that opened the chat. */
  seen?: { origin: string; at: string };
}

/** Where files go to be checked, and how. */
export interface Guard {
  /** What the owner calls it. */
  name: string;
  url: string;
  /** The file alone as the request's body, or in a form, the way Cloudmersive takes it. */
  send: 'file' | 'form';
  /** The form's name for the file. */
  field: string;
  /** Which header carries the key. */
  header: string;
  hasKey: boolean;
  /** It stopped the harmless test virus when it was connected, so documents can go through it. */
  viruses: boolean;
}
/** Storage that speaks the S3 language: Amazon S3, Cloudflare R2, Backblaze B2, MinIO and others. */
export interface Bucket {
  name: string;
  endpoint: string;
  region: string;
  bucket: string;
  /** Put before every name, such as supportium/. */
  folder: string;
  keyId: string;
}

export interface Brand {
  /** As wide as it is, on a clear background. */
  logo: string;
  /** Square, for browser tabs. Made from the logo unless the owner gives another. */
  icon: string;
  color: string;
  /** A few words about the business that anyone may read, at the end of the help center. */
  line: string;
  /** The logo is hard to see on the colour, so it stands on a light plate. */
  plate?: boolean;
  /** The logo has the name in it already, so the name is not written beside it. */
  nameless?: boolean;
  /** No emoji when a visitor presses Done. */
  calm?: boolean;
}

/** In dollars, for a million tokens. */
export interface Price {
  in: number;
  out: number;
  /** Tokens the provider had in its cache, and tokens it put there. */
  read?: number;
  write?: number;
}

/** What one bot used of one model on one day. */
export interface Usage {
  id: Id;
  day: string;
  /** The connection's name, so that it is still known after the connection is gone. */
  on: string;
  model: string;
  botId: Id;
  /** Answers to visitors, the owner's own chats, or help with writing. */
  who: 'visitors' | 'owner' | 'writing';
  /** On the owner's own subscription, so it costs nothing extra. */
  plan: boolean;
  calls: number;
  replies: number;
  in: number;
  out: number;
  read: number;
  write: number;
}

/** The numbers of chats that were deleted, for one bot and one day. */
export interface DayCount {
  id: Id;
  day: string;
  botId: Id;
  chats: number;
  person: number;
  yes: number;
  no: number;
  by: Partial<Record<Basis | 'person', number>>;
}

export interface Mail {
  host: string;
  port: number;
  /** tls: from the first byte. starttls: after a hello. none: only for a server next door. */
  security: 'tls' | 'starttls' | 'none';
  user: string;
  /** The address that mail comes from, and the name beside it. */
  from: string;
  name: string;
  /** Where answers to these mails go. Empty means the same address. */
  replyTo: string;
  /** Tell the team when a ticket comes in. */
  tickets: boolean;
  /** Send a person's reply to a visitor who has left. */
  visitors: boolean;
  /** Where the dashboard opens, for links in mail. */
  link: string;
}

export interface Help {
  on: boolean;
  title: string;
  intro: string;
  /** Before 1.6 the look was kept here. Now it is in Brand. */
  color?: string;
  logo?: string;
  /** main when the chat is on these pages. Empty for none. */
  door: Id;
  /** Where this Supportium is reached, for links to articles. */
  base: string;
}

/** What a field still needs. Never what is in it. */
export type Problem = 'empty' | 'choose' | 'email' | 'link' | 'number' | 'short' | 'long' | 'range' | 'pattern' | 'wrong';
export const PROBLEMS: Problem[] = ['empty', 'choose', 'email', 'link', 'number', 'short', 'long', 'range', 'pattern', 'wrong'];

export interface PageItem {
  ref: string;
  role: string;
  label: string;
  problem?: Problem;
  /** The website's own comment on it, from data-supportium-say. */
  says?: string;
  /** Part of the site's menu. */
  menu?: boolean;
  /** A press deletes or cancels something, so no cursor points at it. */
  careful?: boolean;
  /** Where it stands on the screen, such as "top right". */
  at?: string;
}

/** What the widget reports about the page. Labels only: never what a visitor typed. */
export interface PageMap {
  title: string;
  path: string;
  headings: string[];
  items: PageItem[];
  /** The visible part of the page, drawn by the widget with the refs on it. Used for one answer, and never stored. */
  picture?: string;
}

export interface Tables {
  bots: Bot;
  groups: Group;
  skills: Skill;
  articles: Article;
  conversations: Conversation;
  suggestions: Suggestion;
  settings: Settings;
  people: Person;
  teams: Team;
  collections: Collection;
  media: Media;
  usage: Usage;
  counts: DayCount;
  files: ChatFile;
  stopped: Stopped;
  replies: Saved;
  consents: Consent;
}
export type Table = keyof Tables;
