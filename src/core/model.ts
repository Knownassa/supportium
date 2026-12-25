import type { Tokens } from './analytics.ts';

export interface Tool {
  name: string;
  description: string;
  /** JSON Schema for the input. */
  schema: { type: 'object'; properties: Record<string, unknown>; required: string[] };
  /** The field whose words the visitor reads, so they can appear while the model writes them. */
  shows?: string;
  /** Returns what the model reads next, or `stop` when the turn is over. */
  run(input: Record<string, unknown>): Promise<string | Seen | typeof STOP>;
}

/** Something to look at, with words for a model that cannot see. */
export interface Seen {
  text: string;
  /** A data: address. */
  image: string;
  /** What to say when the provider does not take pictures. */
  blind: string;
}
/** The words of a result, for a provider that only takes text. */
export const wordsOf = (r: string | Seen) => (typeof r === 'string' ? r : r.blind);

export const STOP = Symbol('stop');

export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ModelRequest {
  system: string;
  messages: Turn[];
  tools: Tool[];
  maxSteps: number;
  /** Told after each call how many tokens it took, when the provider says so. */
  used?(tokens: Tokens): void;
  /** Told the visitor's answer so far, each time the model has written more of it. */
  wrote?(text: string): void;
}

/**
 * One AI provider. It runs the whole tool loop and returns the last text the
 * model wrote, which is empty when a tool ended the turn.
 */
export interface Model {
  run(request: ModelRequest): Promise<string>;
}

/** An error whose message is safe to show the owner. */
export class ModelError extends Error {}

/** Checks what a model wants to give a tool, then runs it. */
export const callTool = async (tool: Tool | undefined, input: unknown) => {
  if (!tool) return 'There is no tool with that name.';
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'The input was not an object. Try again.';
  const missing = tool.schema.required.filter((k) => !(k in input));
  if (missing.length) return `Missing: ${missing.join(', ')}. Try again.`;
  return tool.run(input as Record<string, unknown>);
};

/** One entry in a provider's list of models. */
export interface ModelInfo {
  id: string;
  name: string;
}
