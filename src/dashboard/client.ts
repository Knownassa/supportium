import { createContext, useContext, type ReactNode } from 'react';
import type { Article, Bot, Collection, Group, Person, Settings, Skill, Suggestion, Basis, Conversation, Team } from '../core/types.ts';
import { HOME } from '../core/links.ts';
import type { OwnKey } from '../core/own.ts';
import type { Transport } from '../widget/chat.ts';

export interface Row {
  id: string; visitor: string; status: Conversation['status']; botId: string; door: string; page: string; updatedAt: string; last: string; lastFrom: string;
  /** The number of their ticket. 0 when there is none. */
  ticket: number;
  /** Who is in charge, or was last. */
  personId: string;
  /** The team whose ticket this is. */
  teamId: string;
}
export interface State {
  settings: Settings;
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
  /** The owner has asked a bot something already. */
  tried: boolean;
}
export type Call = (method: string, path: string, body?: unknown) => Promise<any>;
export type PageName = 'home' | 'inbox' | 'knowledge' | 'bots' | 'skills' | 'analytics' | 'setup';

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
  /** Shows the website in the recording state. Only the demo has one of its own. */
  record?: (code: string) => void;
  transport: Transport;
  /** Address of this install, for the script tag. Empty in the demo. */
  base: string;
  signOut?: () => void;
  /** The address a teammate opens with their code. */
  joinAt: (code: string) => string;
  /** Something the host wants the owner to see first. */
  notice?: ReactNode;
  /** The host's own part at the end of Settings. */
  account?: ReactNode;
}
export const DeskContext = createContext<Desk>(null as unknown as Desk);
export const useDesk = () => useContext(DeskContext);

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
