import { createContext, useContext, type ReactNode } from 'react';
import type { Article, Bot, Group, Settings, Skill, Suggestion, Basis, Conversation } from '../core/types.ts';
import type { Transport } from '../widget/chat.ts';

export interface Row {
  id: string; visitor: string; status: Conversation['status']; botId: string; door: string; page: string; updatedAt: string; last: string; lastFrom: string;
}
export interface State {
  settings: Settings;
  bots: Bot[];
  groups: Group[];
  skills: Skill[];
  articles: Article[];
  suggestions: Suggestion[];
  conversations: Row[];
  report: { chats: number; solved: number; by: Record<Basis | 'person', number> };
  aiToday: number;
}
export type Call = (method: string, path: string, body?: unknown) => Promise<any>;
export type PageName = 'home' | 'inbox' | 'knowledge' | 'bots' | 'skills' | 'setup';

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
  tryBot: (door: string) => void;
  transport: Transport;
  /** Address of this install, for the script tag. Empty in the demo. */
  base: string;
  signOut?: () => void;
  /** Something the host wants the owner to see first. */
  notice?: ReactNode;
}
export const DeskContext = createContext<Desk>(null as unknown as Desk);
export const useDesk = () => useContext(DeskContext);

export const ago = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
