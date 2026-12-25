import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createApp, type Host } from '../core/api.ts';
import type { Connection } from '../core/types.ts';
import { FIRST, isPlan } from '../core/connect.ts';
import { openChatgpt } from './chatgpt.ts';
import { cliModel, cliModels, cliState } from './cli.ts';
import { anthropicModel, anthropicModels, openaiHear, openaiModel, openaiModels } from './models.ts';
import { openBucket } from './bucket.ts';
import { openFiles } from './files.ts';
import { openGuard } from './guard.ts';
import { openMail } from './mail.ts';
import { openScanner } from './scan.ts';
import { openSlack } from './slack.ts';
import { SqliteStore } from './sqlite.ts';
import { openVault } from './vault.ts';
import { callAction, findPages, findPrices, findReleases, readPage, sendNotice } from './web.ts';

export interface WorkspaceOptions {
  /** Provider keys to use when the owner has not saved one of their own. */
  keys?: { anthropic?: string; openai?: string };
  /** Lets the owner use their own ChatGPT, Codex or Claude Code here. Only for a Supportium that one person runs. */
  plans?: boolean;
  /** Tells the owner about newer versions. Only where the owner updates Supportium themselves. */
  updates?: boolean;
  /** How teammates get a login. Each version has its own way. */
  team?: (store: SqliteStore) => Host['team'];
  /** Where this workspace is on its server, such as /w/ws_1. Empty when it is the only one. */
  at?: string;
}

export const VERSION = String(JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version);
const OPENAI = 'https://api.openai.com/v1';

/** One business: its folder, its database and everything its bots can do. */
export const openWorkspace = (dataDir: string, { keys = {}, plans = false, updates = false, team, at = '' }: WorkspaceOptions = {}) => {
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
  /** One secret of the owner's, kept encrypted under its name. */
  const locked = (name: string) => ({ read: () => vault.open(store.secret(name) ?? ''), write: (v: string) => store.setSecret(name, v && vault.seal(v)) });
  const slack = openSlack(locked('slack'));
  const app = createApp({
    store,
    slack: slack.host,
    team: team?.(store),
    mail: openMail({ ...locked('mail'), anywhere: plans }),
    files: openFiles(dataDir, vault),
    guard: openGuard({ ...locked('guard'), anywhere: plans }),
    bucket: openBucket({ ...locked('bucket'), anywhere: plans, vault }),
    ...(process.env.CLAMAV && { scanner: openScanner(process.env.CLAMAV) }),
    async hear(data, type, name) {
      const s = store.get('settings', 'settings');
      const on = s?.models.connections.find((c) => c.id === s.hears?.on);
      return on?.kind === 'openai' ? openaiHear(key(on), s!.hears!.model, on.baseUrl, data, type, name) : '';
    },
    mediaAt: (id) => `${at}/api/media/${id}`,
    ...(process.env.SUPPORTIUM_MAIL_WAIT && { mailWait: Number(process.env.SUPPORTIUM_MAIL_WAIT) }),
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
    ...(updates && {
      update: {
        current: VERSION,
        docker: existsSync('/.dockerenv'),
        ...(process.env.UPDATE_CHECK !== 'off' && { releases: () => findReleases(process.env.UPDATE_FEED || undefined) }),
      },
    }),
    readPage,
    findPrices,
    findPages: (url) => findPages(url),
    callAction,
    log: (m) => console.error(m),
  });
  app.tidy();
  /** Someone wrote in Slack. Slack wants an answer at once, so the work goes on after it. */
  const slackEvent = (raw: string, headers: Record<string, unknown>) => slack.event(raw, headers, (m) => void app.hear(m).catch((e) => console.error(e)));
  return { store, vault, app, at, begin: app.begin, chatgpt, slackEvent };
};
export type Workspace = ReturnType<typeof openWorkspace>;
