// Lets the example think with the viewer's own Claude, when the page is opened there.

import { STOP, type Model } from '../core/model.ts';

export type Sample = (input: { role: string; content: string }[], opts: Record<string, unknown>) => Promise<{ text: string }>;

export const findSample = async () => {
  const claude = (window as unknown as { claude?: { use(name: string): Promise<Sample | null> } }).claude;
  try {
    return (await claude?.use('sample')) ?? null;
  } catch {
    return null;
  }
};

export const sampleModel = (sample: Sample): Model => ({
  async run({ system, messages, tools }) {
    const stop = new AbortController();
    let stopped = false;
    const [first, ...rest] = messages;
    try {
      const r = await sample([{ role: first.role, content: `${system}\n\n---\n\n${first.content}` }, ...rest], {
        signal: stop.signal,
        ...(tools.length && {
          tools: tools.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.schema,
            execute: async (input: Record<string, unknown>) => {
              if (stopped) return 'The turn is over.';
              const out = await t.run(input ?? {});
              if (out !== STOP) return out;
              stopped = true;
              setTimeout(() => stop.abort());
              return 'Sent. The turn is over, write nothing more.';
            },
          })),
        }),
      });
      return stopped ? '' : r.text;
    } catch (e) {
      if (stopped) return '';
      throw e;
    }
  },
});
