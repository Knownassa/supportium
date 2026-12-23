export interface Tool {
  name: string;
  description: string;
  /** JSON Schema for the input. */
  schema: { type: 'object'; properties: Record<string, unknown>; required: string[] };
  /** Returns what the model reads next, or `stop` when the turn is over. */
  run(input: Record<string, unknown>): Promise<string | typeof STOP>;
}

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
