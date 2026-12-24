import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from '../core/api.ts';
import { seed } from '../core/seed.ts';
import type { Connection } from '../core/types.ts';
import { FIRST, isPlan } from '../core/connect.ts';
import { openChatgpt } from './chatgpt.ts';
import { cliModel, cliModels, cliState } from './cli.ts';
import { anthropicModel, anthropicModels, openaiModel, openaiModels } from './models.ts';
import { SqliteStore } from './sqlite.ts';
import { openVault } from './vault.ts';
import { callAction, readPage, sendNotice } from './web.ts';

export interface WorkspaceOptions {
  /** Provider keys to use when the owner has not saved one of their own. */
  keys?: { anthropic?: string; openai?: string };
  /** Lets the owner use their own ChatGPT, Codex or Claude Code here. Only for a Supportium that one person runs. */
  plans?: boolean;
}

const OPENAI = 'https://api.openai.com/v1';

/** One business: its folder, its database and everything its bots can do. */
export const openWorkspace = (dataDir: string, { keys = {}, plans = false }: WorkspaceOptions = {}) => {
  mkdirSync(dataDir, { recursive: true });
  const store = new SqliteStore(join(dataDir, 'supportium.sqlite'));
  const vault = openVault(dataDir);
  const secret = (id: string) => (id === FIRST ? 'provider-key' : `key:${id}`);
  const key = (on: Connection) => {
    const own = store.secret(secret(on.id));
    if (own) return vault.open(own);
    // A key from the environment only goes to the provider it belongs to. Before 1.1 it went wherever the settings pointed.
    if (on.kind === 'anthropic') return (!on.baseUrl || on.id === FIRST ? keys.anthropic : '') ?? '';
    return (on.baseUrl === OPENAI || on.id === FIRST ? keys.openai : '') ?? '';
  };
  const chatgpt = plans ? openChatgpt({ read: (n) => vault.open(store.secret(n) ?? ''), write: (n, v) => store.setSecret(n, v && vault.seal(v)) }) : null;
  const app = createApp({
    store,
    serverKeys: [...(keys.anthropic ? ['anthropic' as const] : []), ...(keys.openai ? ['openai' as const] : [])],
    model(pick, on) {
      if (!pick || !on || (isPlan(on.kind) && !chatgpt)) return null;
      if (on.kind === 'anthropic') return key(on) ? anthropicModel(key(on), pick.model, on.baseUrl || undefined) : null;
      if (on.kind === 'openai') return openaiModel(key(on), pick.model, on.baseUrl);
      return on.kind === 'chatgpt' ? chatgpt!.model(pick.model) : cliModel(on.kind, pick.model);
    },
    async listModels(on) {
      if (on.kind === 'anthropic') return anthropicModels(key(on), on.baseUrl || undefined);
      if (on.kind === 'openai') return openaiModels(key(on), on.baseUrl);
      if (!chatgpt) return [];
      return on.kind === 'chatgpt' ? chatgpt.models() : cliModels(on.kind);
    },
    saveKey: (id, k) => store.setSecret(secret(id), k && vault.seal(k)),
    ...(chatgpt && {
      plans: {
        async state() {
          const [codex, claude] = await Promise.all([cliState('codex'), cliState('claude-code')]);
          const who = chatgpt.signedIn();
          return { codex, 'claude-code': claude, chatgpt: { found: true, signedIn: !!who, note: who ? `Signed in as ${who}` : 'Sign in to ChatGPT first.' } };
        },
        signIn: async (home: string) => chatgpt.begin(home),
        signOut: () => chatgpt.signOut(),
      },
    }),
    saveNotify: (address) => store.setSecret('notify', address && vault.seal(address)),
    async notify(notice) {
      const address = vault.open(store.secret('notify') ?? '');
      if (!address) throw new Error('The saved address could not be read. Save it again.');
      await sendNotice(address, notice);
    },
    readPage,
    callAction,
    log: (m) => console.error(m),
  });
  app.tidy();
  /** The first things in a new workspace: the example shop, or one bot to start from. */
  const begin = ({ example, company }: { example: boolean; company: string }) => {
    const now = new Date().toISOString();
    if (example) return seed(store, now);
    store.put('bots', {
      id: 'bot_first', name: 'Sunny', role: 'Answers questions about our business.', instructions: '', color: '#c6de41',
      welcome: 'Hi! What can I help you with?', quickReplies: [], beyond: 'careful', guide: true, skillIds: [], createdAt: now, updatedAt: now,
    });
    store.put('settings', { ...app.settings(), company: company.trim().slice(0, 80) });
  };
  return { store, app, begin, chatgpt };
};
export type Workspace = ReturnType<typeof openWorkspace>;
