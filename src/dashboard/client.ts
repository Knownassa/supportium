import { createContext, useContext, type ReactNode } from 'react';
import type { Article, Bot, Collection, Group, Person, Saved, Settings, Skill, Suggestion, Basis, Conversation, Team } from '../core/types.ts';
import { HOME } from '../core/links.ts';
import type { OwnKey } from '../core/own.ts';
import type { Release } from '../core/update.ts';
import type { Transport } from '../widget/chat.ts';
import type { Place } from './switcher.tsx';

export interface Row {
  id: string; visitor: string; status: Conversation['status']; botId: string; door: string; page: string; updatedAt: string; last: string; lastFrom: string;
  /** The number of their ticket. 0 when there is none. */
  ticket: number;
  /** What the ticket is about, in the visitor's words. */
  about: string;
  /** Who is in charge, or was last. */
  personId: string;
  /** The team whose ticket this is. */
  teamId: string;
  /** When the ticket closes by itself. Empty when it does not. */
  until: string;
  /** The ticket ran out without a message. */
  expired: boolean;
  /** Put aside until then. Empty when it is not. */
  snoozed: string;
  /** It was snoozed and came back, and nobody has answered since: the visitor wrote, or its day came. */
  back: '' | 'reply' | 'time' | 'person';
  /** People who were named in a note and have not looked after it yet. */
  calls: string[];
}
export interface State {
  settings: Settings;
  /** The bot that opens every chat. */
  mainId: string;
  bots: Bot[];
  groups: Group[];
  skills: Skill[];
  articles: Article[];
  collections: Collection[];
  teams: Team[];
  suggestions: Suggestion[];
  conversations: Row[];
  /** The skills that come with Supportium, and which are switched on. */
  own: { key: OwnKey; on: boolean }[];
  report: { chats: number; solved: number; by: Record<Basis | 'person', number> };
  aiToday: number;
  /** What went wrong last with a connection, by its id. */
  trouble: Record<string, string>;
  serverKeys: ('anthropic' | 'openai')[];
  /** Whoever is logged in. */
  me: Person;
  /** Everyone who can answer visitors. */
  people: Person[];
  /** Tickets can go to Slack from here. */
  slack: boolean;
  /** A mail service can be connected here. */
  mail: boolean;
  /** The owner's own subscription can be used here. */
  plans: boolean;
  /** What the team sends again and again, the most used first. */
  replies: Saved[];
  /** A model can help with writing. */
  writes: boolean;
  /** Which Supportium this is, and whether a newer one is out. Null where someone else looks after that. */
  version: { current: string; docker: boolean; /** This server may ask GitHub. */ can: boolean; on: boolean; at: string; next: Release | null; hidden: boolean } | null;
  /** The owner has asked a bot something already. */
  tried: boolean;
}
export type Call = (method: string, path: string, body?: unknown) => Promise<any>;
export type PageName = 'home' | 'inbox' | 'knowledge' | 'bots' | 'skills' | 'analytics' | 'setup' | 'me';

export type Look = 'dark' | 'light' | 'auto';

export interface Desk {
  state: State;
  call: Call;
  /** Runs a change, refreshes, and shows what happened. Returns null when it failed. */
  act: (what: () => Promise<any>, said?: string) => Promise<any>;
  go: (page: PageName, id?: string) => void;
  id?: string;
  /** On a phone: back to the list. */
  leave: () => void;
  /** The details beside a chat. */
  panel: boolean;
  setPanel: (open: boolean) => void;
  look: Look;
  setLook: (look: Look) => void;
  /** Opens the chat on top of the dashboard, with a first question if there is one. */
  tryBot: (door: string, ask?: string) => void;
  /** Shows the help center, where it has no address of its own. */
  openHelp?: (path?: string) => void;
  /** Opens the chat as a page. On a real server it has an address of its own. */
  openChat?: () => void;
  /** Shows the website in the recording state. Only the demo has one of its own. */
  record?: (code: string) => void;
  transport: Transport;
  /** Address of this install, for the script tag. Empty in the demo. */
  base: string;
  signOut?: () => void;
  places?: Place[];
  users?: Place[];
  /** The address a teammate opens with their code. */
  joinAt: (code: string) => string;
  /** Something the host wants the owner to see first. */
  notice?: ReactNode;
  /** The host's own part at the end of Settings. */
  account?: ReactNode;
}
export const DeskContext = createContext<Desk>(null as unknown as Desk);
export const useDesk = () => useContext(DeskContext);

/** The bot that opens every chat. */
export const mainOf = (s: State) => s.bots.find((b) => b.id === s.mainId) ?? s.bots[0];
/** Groups from before 1.6 that a script may still open. The ones the main bot leads are the whole team now. */
export const oldGroups = (s: State) => s.groups.filter((g) => g.leadId !== s.mainId);
/** Waits for a person now. A snoozed ticket does not. */
export const waits = (c: Row) => c.status === 'waiting' && !c.snoozed;
/** A moment, such as Friday at 9:00. */
export const moment = (iso: string) => {
  const d = new Date(iso);
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
  const day = days === 0 ? 'today' : days === 1 ? 'tomorrow' : d.toLocaleDateString('en', days > 1 && days < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' });
  return `${day} at ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
};
/** How long until then, such as 3 days. */
export const left = (iso: string) => {
  const h = Math.max(0, Date.parse(iso) - Date.now()) / 3600e3;
  return h < 1 ? 'an hour' : h < 24 ? count(Math.round(h), 'hour') : count(Math.round(h / 24), 'day');
};

/** The guide for owners, on the website. */
export const DOCS = `${HOME}/docs/`;

export const ago = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const owns = (s: State, key: OwnKey) => s.own.some((o) => o.key === key && o.on);
/** Stops in walkthroughs that more than one visitor could not find. */
export const broken = (s: State) =>
  owns(s, 'mend') ? s.skills.flatMap((k) => (k.on ? (k.lost ?? []) : []).filter((l) => l.times > 1).map((l) => ({ ...l, skill: k }))) : [];
