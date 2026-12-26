import Anthropic from '@anthropic-ai/sdk';
import { callTool, ModelError, STOP, wordsOf, type Seen, type Model, type ModelInfo, type ModelRequest } from '../core/model.ts';
import { follow } from '../core/sofar.ts';
import { events } from './sse.ts';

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

/** Models that refused to answer piece by piece. They are asked for whole answers from then on. */
const whole = new Set<string>();

/** Claude, through Anthropic's own SDK. */
export const anthropicModel = (apiKey: string, model: string, baseURL?: string): Model => {
  const client = new Anthropic({ apiKey, timeout: TIMEOUT, maxRetries: 1, ...(baseURL && { baseURL }) });
  return {
    async run({ system, messages, tools, maxSteps, used, wrote }: ModelRequest) {
      const name = `${baseURL ?? ''} ${model}`;
      const turns: Anthropic.MessageParam[] = messages.map((m) => ({ role: m.role, content: m.content }));
      const defs: Anthropic.Tool[] = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema }));
      // Set once a picture was sent, to take it back if this model cannot see.
      let shown: { block: Anthropic.ToolResultBlockParam; seen: Seen } | undefined;
      for (let i = 0; i < maxSteps; i++) {
        let r: Anthropic.Message;
        const live = !!wrote && !whole.has(name);
        try {
          const ask: Anthropic.MessageCreateParamsNonStreaming = {
            model,
            max_tokens: 16000,
            system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
            messages: turns,
            ...(defs.length && { tools: live ? defs.map((d) => ({ ...d, eager_input_streaming: true })) : defs }),
            ...(QUICK.test(model) && { output_config: { effort: 'low' as const } }),
          };
          if (live) {
            const on = follow(tools, wrote!);
            const stream = client.messages.stream(ask);
            stream.on('streamEvent', (e) => {
              if (e.type === 'content_block_start' && e.content_block.type === 'tool_use') on(e.index, { name: e.content_block.name });
              else if (e.type === 'content_block_delta' && e.delta.type === 'input_json_delta') on(e.index, { json: e.delta.partial_json });
            });
            r = await stream.finalMessage();
          } else r = await client.messages.create(ask);
        } catch (e) {
          if (live && e instanceof Anthropic.APIError && e.status === 400) {
            whole.add(name);
            i--;
            continue;
          }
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

interface Said { choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } | null }

/** Puts an answer that comes in pieces together again. */
const gather = async (body: ReadableStream<Uint8Array>, on: ReturnType<typeof follow>): Promise<Said> => {
  let content = '';
  let usage: Said['usage'];
  let ended = false;
  const calls: (ToolCall & { at: number })[] = [];
  for await (const e of events(body)) {
    if (e.error) throw new ModelError('The provider stopped before it was done.');
    if (e.usage) usage = e.usage;
    const c = e.choices?.[0];
    if (e.done || c?.finish_reason) ended = true;
    if (c?.delta?.content) content += c.delta.content;
    for (const d of c?.delta?.tool_calls ?? []) {
      const at = d.index ?? 0;
      let call = calls.findLast((x) => x.at === at);
      // Some providers give every call the same number, and only the id tells them apart.
      if (!call || (d.id && call.id && d.id !== call.id)) calls.push((call = { ...d, at, id: d.id ?? '', type: 'function', function: { name: '', arguments: '' } }));
      if (d.id) call!.id = d.id;
      if (d.function?.name) call!.function.name = d.function.name;
      if (d.function?.arguments) call!.function.arguments += d.function.arguments;
      on(calls.indexOf(call!), { name: d.function?.name, json: d.function?.arguments });
    }
  }
  if (!ended) throw new ModelError('The provider stopped before it was done.');
  return { usage, choices: [{ message: { content, tool_calls: calls.map(({ at: _, index: __, ...c }: ToolCall & { at: number; index?: number }) => ({ ...c, id: c.id || `call_${calls.length}` })) } }] };
};

/**
 * Anything that speaks the chat completions format: OpenAI, OpenRouter, Gemini, Groq, Ollama and others.
 * more goes along with every request, such as the most tokens an answer may take.
 */
export const openaiModel = (apiKey: string, model: string, baseUrl: string, more: Record<string, unknown> = {}): Model => ({
  async run({ system, messages, tools, maxSteps, used, wrote }: ModelRequest) {
    const name = `${baseUrl} ${model}`;
    const turns: Record<string, unknown>[] = [{ role: 'system', content: system }, ...messages];
    // Set once a picture was sent, to take it back if this model cannot see.
    let shown: { at: Record<string, unknown>; words: string } | undefined;
    for (let i = 0; i < maxSteps; i++) {
      const live = !!wrote && !whole.has(name);
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT),
        headers: { 'content-type': 'application/json', ...(apiKey && { authorization: `Bearer ${apiKey}` }) },
        body: JSON.stringify({
          ...more,
          model,
          messages: turns,
          ...(live && { stream: true, stream_options: { include_usage: true } }),
          ...(tools.length && {
            tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.schema } })),
          }),
        }),
      });
      if (live && [400, 404, 405, 415, 422, 501].includes(res.status)) {
        whole.add(name);
        i--;
        continue;
      }
      if (!res.ok && shown && [400, 404, 415, 422].includes(res.status)) {
        shown.at.content = shown.words;
        shown = undefined;
        continue;
      }
      if (!res.ok) throw new ModelError(explain(res.status));
      const said = live && res.body && /event-stream/.test(res.headers.get('content-type') ?? '') ? await gather(res.body, follow(tools, wrote!)) : ((await res.json()) as Said);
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
