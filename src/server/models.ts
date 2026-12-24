import Anthropic from '@anthropic-ai/sdk';
import { callTool, ModelError, STOP, wordsOf, type Seen, type Model, type ModelInfo, type ModelRequest } from '../core/model.ts';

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

/** Models that can be told to think less. A visitor is waiting, and support questions are short. */
const QUICK = /^claude-(opus|sonnet|fable)-5|^claude-haiku-5/;

/** Claude, through Anthropic's own SDK. */
export const anthropicModel = (apiKey: string, model: string, baseURL?: string): Model => {
  const client = new Anthropic({ apiKey, timeout: TIMEOUT, maxRetries: 1, ...(baseURL && { baseURL }) });
  return {
    async run({ system, messages, tools, maxSteps, used }: ModelRequest) {
      const turns: Anthropic.MessageParam[] = messages.map((m) => ({ role: m.role, content: m.content }));
      const defs: Anthropic.Tool[] = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema }));
      // Set once a picture was sent, to take it back if this model cannot see.
      let shown: { block: Anthropic.ToolResultBlockParam; seen: Seen } | undefined;
      for (let i = 0; i < maxSteps; i++) {
        let r: Anthropic.Message;
        try {
          r = await client.messages.create({
            model,
            max_tokens: 16000,
            system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
            messages: turns,
            ...(defs.length && { tools: defs }),
            ...(QUICK.test(model) && { output_config: { effort: 'low' as const } }),
          });
        } catch (e) {
          if (shown && e instanceof Anthropic.APIError && e.status === 400) {
            shown.block.content = shown.seen.blind;
            shown = undefined;
            continue;
          }
          if (e instanceof Anthropic.APIError) throw new ModelError(explain(e.status));
          throw e;
        }
        used?.({ in: r.usage.input_tokens, out: r.usage.output_tokens, read: r.usage.cache_read_input_tokens ?? 0, write: r.usage.cache_creation_input_tokens ?? 0 });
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
          const block: Anthropic.ToolResultBlockParam = { type: 'tool_result', tool_use_id: b.id, content: wordsOf(result) };
          if (typeof result !== 'string') {
            block.content = [{ type: 'text', text: result.text }, { type: 'image', source: { type: 'base64', media_type: /^data:(image\/(?:jpeg|png|webp))/.exec(result.image)?.[1] as 'image/jpeg' ?? 'image/jpeg', data: result.image.slice(result.image.indexOf(',') + 1) } }];
            shown = { block, seen: result };
          }
          results.push(block);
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
  async run({ system, messages, tools, maxSteps, used }: ModelRequest) {
    const turns: Record<string, unknown>[] = [{ role: 'system', content: system }, ...messages];
    // Set once a picture was sent, to take it back if this model cannot see.
    let shown: { at: Record<string, unknown>; words: string } | undefined;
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
      if (!res.ok && shown && [400, 404, 415, 422].includes(res.status)) {
        shown.at.content = shown.words;
        shown = undefined;
        continue;
      }
      if (!res.ok) throw new ModelError(explain(res.status));
      const said = (await res.json()) as { choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } };
      const message = said.choices?.[0]?.message;
      if (said.usage) {
        // Here the cached tokens are part of the others.
        const read = said.usage.prompt_tokens_details?.cached_tokens ?? 0;
        used?.({ in: (said.usage.prompt_tokens ?? 0) - read, out: said.usage.completion_tokens ?? 0, read, write: 0 });
      }
      if (!message) throw new ModelError('The provider sent an empty answer.');
      const calls = message.tool_calls ?? [];
      if (!calls.length) return message.content ?? '';
      turns.push({ role: 'assistant', content: message.content ?? '', tool_calls: calls });
      let seen: Seen | undefined;
      for (const c of calls) {
        let input: unknown;
        try {
          input = JSON.parse(c.function.arguments || '{}');
        } catch {
          input = null;
        }
        const result = await callTool(tools.find((t) => t.name === c.function.name), input);
        if (result === STOP) return '';
        if (typeof result !== 'string') seen = result;
        turns.push({ role: 'tool', tool_call_id: c.id, content: typeof result === 'string' ? result : 'The picture is in the next message.' });
      }
      // This format takes pictures from the user only.
      if (seen) {
        const at = { role: 'user', content: [{ type: 'text', text: seen.text }, { type: 'image_url', image_url: { url: seen.image } }] };
        turns.push(at);
        shown = { at, words: seen.blind };
      }
    }
    throw new ModelError('The model took too many steps.');
  },
});

/** Writes a voice message down, with any provider that has OpenAI's address for it. */
export const openaiHear = async (apiKey: string, model: string, baseUrl: string, data: Uint8Array, type: string, name: string) => {
  const form = new FormData();
  form.set('file', new Blob([data as BlobPart], { type }), name);
  form.set('model', model);
  const res = await fetch(`${baseUrl}/audio/transcriptions`, { method: 'POST', signal: AbortSignal.timeout(TIMEOUT), headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {}, body: form });
  if (!res.ok) throw new ModelError(res.status === 404 ? 'This provider cannot write voice messages down, or does not know that model.' : explain(res.status));
  return String(((await res.json()) as { text?: string }).text ?? '');
};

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
