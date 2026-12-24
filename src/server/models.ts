import Anthropic from '@anthropic-ai/sdk';
import { callTool, ModelError, STOP, type Model, type ModelInfo, type ModelRequest } from '../core/model.ts';

const TIMEOUT = 60_000;

const explain = (status: number | undefined) =>
  status === 401 || status === 403
    ? 'The provider refused the key.'
    : status === 404
      ? 'The provider does not know this model or address.'
      : status === 429
        ? 'The provider says the limit is reached. Try again later.'
        : status === 400
          ? 'The provider refused the request. This model may not support tools.'
          : 'The provider did not answer.';

/** Claude, through Anthropic's own SDK. */
export const anthropicModel = (apiKey: string, model: string, baseURL?: string): Model => {
  const client = new Anthropic({ apiKey, timeout: TIMEOUT, maxRetries: 1, ...(baseURL && { baseURL }) });
  return {
    async run({ system, messages, tools, maxSteps }: ModelRequest) {
      const turns: Anthropic.MessageParam[] = messages.map((m) => ({ role: m.role, content: m.content }));
      const defs: Anthropic.Tool[] = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema }));
      for (let i = 0; i < maxSteps; i++) {
        let r: Anthropic.Message;
        try {
          r = await client.messages.create({
            model,
            max_tokens: 16000,
            system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
            messages: turns,
            ...(defs.length && { tools: defs }),
          });
        } catch (e) {
          if (e instanceof Anthropic.APIError) throw new ModelError(explain(e.status));
          throw e;
        }
        if (r.stop_reason !== 'tool_use') {
          if (r.stop_reason !== 'end_turn') throw new ModelError(`The model stopped early (${r.stop_reason}).`);
          return r.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
        }
        turns.push({ role: 'assistant', content: r.content });
        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const b of r.content) {
          if (b.type !== 'tool_use') continue;
          const result = await callTool(tools.find((t) => t.name === b.name), b.input);
          if (result === STOP) return '';
          results.push({ type: 'tool_result', tool_use_id: b.id, content: result });
        }
        turns.push({ role: 'user', content: results });
      }
      throw new ModelError('The model took too many steps.');
    },
  };
};

export const anthropicModels = async (apiKey: string, baseURL?: string) => {
  const client = new Anthropic({ apiKey, timeout: 15_000, maxRetries: 0, ...(baseURL && { baseURL }) });
  try {
    const out: ModelInfo[] = [];
    for await (const m of client.models.list({ limit: 100 })) out.push({ id: m.id, name: m.display_name || m.id });
    return out;
  } catch (e) {
    if (e instanceof Anthropic.APIError) throw new ModelError(explain(e.status));
    throw e;
  }
};

interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

/** Anything that speaks the chat completions format: OpenAI, OpenRouter, Gemini, Groq, Ollama and others. */
export const openaiModel = (apiKey: string, model: string, baseUrl: string): Model => ({
  async run({ system, messages, tools, maxSteps }: ModelRequest) {
    const turns: Record<string, unknown>[] = [{ role: 'system', content: system }, ...messages];
    for (let i = 0; i < maxSteps; i++) {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT),
        headers: { 'content-type': 'application/json', ...(apiKey && { authorization: `Bearer ${apiKey}` }) },
        body: JSON.stringify({
          model,
          messages: turns,
          ...(tools.length && {
            tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.schema } })),
          }),
        }),
      });
      if (!res.ok) throw new ModelError(explain(res.status));
      const message = ((await res.json()) as { choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[] }).choices?.[0]
        ?.message;
      if (!message) throw new ModelError('The provider sent an empty answer.');
      const calls = message.tool_calls ?? [];
      if (!calls.length) return message.content ?? '';
      turns.push({ role: 'assistant', content: message.content ?? '', tool_calls: calls });
      for (const c of calls) {
        let input: unknown;
        try {
          input = JSON.parse(c.function.arguments || '{}');
        } catch {
          input = null;
        }
        const result = await callTool(tools.find((t) => t.name === c.function.name), input);
        if (result === STOP) return '';
        turns.push({ role: 'tool', tool_call_id: c.id, content: result });
      }
    }
    throw new ModelError('The model took too many steps.');
  },
});

/** Kinds of model that cannot hold a conversation. */
const NOT_CHAT = /embed|whisper|tts|audio|transcri|speech|image|dall-e|imagen|veo|sora|moderation|rerank|realtime|guard|ocr|lyria|aqa/i;

interface Listed { id: string; name?: string; display_name?: string; type?: string; supported_parameters?: string[] }

export const openaiModels = async (apiKey: string, baseUrl: string): Promise<ModelInfo[]> => {
  const res = await fetch(`${baseUrl}/models`, {
    signal: AbortSignal.timeout(15_000),
    headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {},
  });
  if (!res.ok) throw new ModelError(explain(res.status));
  const body = (await res.json()) as { data?: Listed[] } | Listed[];
  return (Array.isArray(body) ? body : (body.data ?? []))
    // Some providers say which models can use tools. A bot needs one that can.
    .filter((m) => m?.id && !NOT_CHAT.test(m.id) && (!m.supported_parameters || m.supported_parameters.includes('tools')) && (!m.type || ['chat', 'model', 'language', 'llm'].includes(m.type)))
    .map((m) => ({ id: m.id, name: m.name || m.display_name || m.id }))
    .sort((a, b) => a.name.localeCompare(b.name));
};
