import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createApp, type Host } from '../core/api.ts';
import type { Connection } from '../core/types.ts';
import { FIRST, isPlan } from '../core/connect.ts';
import { openChatgpt } from './chatgpt.ts';
import { cliModel, cliModels, cliState } from './cli.ts';
import { anthropicModel, anthropicModels, openaiModel, openaiModels } from './models.ts';
import { openSlack } from './slack.ts';
import { SqliteStore } from './sqlite.ts';
import { openVault } from './vault.ts';
import { callAction, findPages, readPage, sendNotice } from './web.ts';

export interface WorkspaceOptions {
  /** Provider keys to use when the owner has not saved one of their own. */
  keys?: { anthropic?: string; openai?: string };
  /** Lets the owner use their own ChatGPT, Codex or Claude Code here. Only for a Supportium that one person runs. */
  plans?: boolean;
  /** How teammates get a login. Each version has its own way. */
  team?: (store: SqliteStore) => Host['team'];
}

const OPENAI = 'https://api.openai.com/v1';

/** One business: its folder, its database and everything its bots can do. */
export const openWorkspace = (dataDir: string, { keys = {}, plans = false, team }: WorkspaceOptions = {}) => {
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
  const slack = openSlack({ read: () => vault.open(store.secret('slack') ?? ''), write: (v) => store.setSecret('slack', v && vault.seal(v)) });
  const app = createApp({
    store,
    slack: slack.host,
    team: team?.(store),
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
    findPages: (url) => findPages(url),
    callAction,
    log: (m) => console.error(m),
  });
  app.tidy();
  /** Someone wrote in Slack. Slack wants an answer at once, so the work goes on after it. */
  const slackEvent = (raw: string, headers: Record<string, unknown>) => slack.event(raw, headers, (m) => void app.hear(m).catch((e) => console.error(e)));
  return { store, app, begin: app.begin, chatgpt, slackEvent };
};
export type Workspace = ReturnType<typeof openWorkspace>;
