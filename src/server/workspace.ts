import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from '../core/api.ts';
import { seed } from '../core/seed.ts';
import type { Settings } from '../core/types.ts';
import { anthropicModel, anthropicModels, openaiModel, openaiModels } from './models.ts';
import { SqliteStore } from './sqlite.ts';
import { openVault } from './vault.ts';
import { callAction, readPage, sendNotice } from './web.ts';

export interface WorkspaceOptions {
  /** Provider keys to use when the owner has not saved one of their own. */
  keys?: { anthropic?: string; openai?: string };
}

/** One business: its folder, its database and everything its bots can do. */
export const openWorkspace = (dataDir: string, { keys = {} }: WorkspaceOptions = {}) => {
  mkdirSync(dataDir, { recursive: true });
  const store = new SqliteStore(join(dataDir, 'supportium.sqlite'));
  const vault = openVault(dataDir);
  const key = (s: Settings) => {
    const own = store.secret('provider-key');
    if (own) return vault.open(own);
    return (s.provider.kind === 'anthropic' ? keys.anthropic : keys.openai) ?? '';
  };
  const base = (s: Settings) => s.provider.baseUrl || 'https://api.openai.com/v1';
  const app = createApp({
    store,
    model(s) {
      const { kind, model } = s.provider;
      if (kind === 'none' || !model) return null;
      if (kind === 'anthropic') return key(s) ? anthropicModel(key(s), model, s.provider.baseUrl || undefined) : null;
      return openaiModel(key(s), model, base(s));
    },
    listModels: (s) => (s.provider.kind === 'anthropic' ? anthropicModels(key(s), s.provider.baseUrl || undefined) : openaiModels(key(s), base(s))),
    saveKey: (k) => store.setSecret('provider-key', k && vault.seal(k)),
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
  return { store, app, begin };
};
export type Workspace = ReturnType<typeof openWorkspace>;
