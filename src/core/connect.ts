// The ways to connect an AI model, and who each of them may answer.

import type { Bot, Connection, Kind, ModelPick, Models, Settings } from './types.ts';

export interface Place {
  kind: Kind;
  name: string;
  baseUrl: string;
  /** One line under the name when the owner chooses. */
  about: string;
  /** Where the owner gets a key. */
  keys?: string;
}

/** Providers on the internet. The owner pays them for what the bots use. */
export const ONLINE: Place[] = [
  { kind: 'anthropic', name: 'Claude', baseUrl: '', about: 'By Anthropic', keys: 'https://platform.claude.com/settings/keys' },
  { kind: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', about: 'GPT models', keys: 'https://platform.openai.com/api-keys' },
  { kind: 'openai', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', about: 'Many makers, one key', keys: 'https://openrouter.ai/settings/keys' },
  { kind: 'openai', name: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', about: 'By Google', keys: 'https://aistudio.google.com/apikey' },
  { kind: 'openai', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', about: 'Open models, fast', keys: 'https://console.groq.com/keys' },
  { kind: 'openai', name: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', about: 'Made in Europe', keys: 'https://console.mistral.ai/api-keys' },
  { kind: 'openai', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', about: 'Low prices', keys: 'https://platform.deepseek.com/api_keys' },
  { kind: 'openai', name: 'Grok', baseUrl: 'https://api.grok.com/v1', about: 'By xAI', keys: 'https://console.x.ai' },
  { kind: 'openai', name: 'Together', baseUrl: 'https://api.together.ai/v1', about: 'Open models', keys: 'https://api.together.ai/settings/api-keys' },
  { kind: 'openai', name: 'Another provider', baseUrl: '', about: 'Any OpenAI-style address' },
];

/** Models on the computer that runs Supportium. They need no key. */
export const LOCAL: Place[] = [
  { kind: 'openai', name: 'Ollama', baseUrl: 'http://localhost:11434/v1', about: 'No key, nothing leaves it' },
  { kind: 'openai', name: 'LM Studio', baseUrl: 'http://localhost:1234/v1', about: 'No key, nothing leaves it' },
];

export type Plan = 'chatgpt' | 'codex' | 'claude-code';

/** Someone's own subscription. There is at most one of each, and its id is its kind. */
export const PLANS: (Place & { kind: Plan })[] = [
  { kind: 'chatgpt', name: 'ChatGPT plan', baseUrl: '', about: 'Plus or Pro' },
  { kind: 'codex', name: 'Codex', baseUrl: '', about: 'The Codex app on this server' },
  { kind: 'claude-code', name: 'Claude Code', baseUrl: '', about: 'The Claude Code app on this server' },
];

/**
 * These plans are sold to one person for their own use, so they answer the owner
 * in the dashboard and never a visitor. docs/models.md has the providers' own words.
 */
export const isPlan = (kind: Kind): kind is Plan => PLANS.some((p) => p.kind === kind);

/** What a computer nearby is called, so that nobody has to read an address. */
export const placeName = (baseUrl: string) => [...ONLINE, ...LOCAL].find((p) => p.baseUrl && p.baseUrl === baseUrl)?.name ?? (URL.canParse(baseUrl) ? new URL(baseUrl).host : 'Another provider');

export const NO_MODELS: Models = { connections: [], main: null, backup: null, desk: null };

/** How settings looked before 1.1: one provider for everything. */
export interface OldProvider { kind: 'none' | 'anthropic' | 'openai'; baseUrl: string; model: string; hasKey: boolean }

/** The id of the connection that came from the old settings. Its key stays where it was. */
export const FIRST = 'first';

export const fromOld = (p?: OldProvider): Models => {
  if (!p || p.kind === 'none') return NO_MODELS;
  const baseUrl = p.baseUrl || (p.kind === 'openai' ? 'https://api.openai.com/v1' : '');
  const first: Connection = { id: FIRST, kind: p.kind, name: p.kind === 'anthropic' ? 'Claude' : placeName(baseUrl), baseUrl, hasKey: p.hasKey };
  return { ...NO_MODELS, connections: [first], main: p.model ? { on: FIRST, model: p.model } : null };
};

export interface Candidate { pick: ModelPick; on: Connection }

/** The models that may answer now, best first. */
export const candidates = (s: Settings, bot: Bot, own: boolean): Candidate[] => {
  const { connections, main, backup, desk } = s.models;
  const out: Candidate[] = [];
  for (const pick of [own ? desk : null, bot.model, main, backup]) {
    const on = pick && connections.find((c) => c.id === pick.on);
    if (!pick || !on || (isPlan(on.kind) && !own)) continue;
    if (!out.some((x) => x.pick.on === pick.on && x.pick.model === pick.model)) out.push({ pick, on });
  }
  return out;
};

/** The model that writes voice messages down, at the providers known to have one. */
export const ears = (c: Pick<Connection, 'kind' | 'baseUrl'>) => (c.kind === 'openai' ? ({ 'https://api.openai.com/v1': 'gpt-transcribe', 'https://api.groq.com/openai/v1': 'whisper-large-v3-turbo' } as Record<string, string>)[c.baseUrl] ?? '' : '');
