import type { Tool } from './model.ts';

/** The words of one field in JSON that is still being written, or null before they begin. */
export const soFar = (json: string, field: string): string | null => {
  // Inside other words these quotes would have a backslash before them.
  const at = new RegExp(`(?<!\\\\)"${field}"\\s*:\\s*"`).exec(json);
  if (!at) return null;
  let raw = /^(?:[^"\\]|\\[\s\S])*/.exec(json.slice(at.index + at[0].length))![0];
  // The last letter may be half here.
  raw = raw.replace(/\\u[0-9a-fA-F]{0,3}$/, '').replace(/\\ud[89ab][0-9a-f]{2}$/i, '');
  try {
    return JSON.parse(`"${raw.replace(/[\u0000-\u001f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}"`);
  } catch {
    return null;
  }
};

/** Follows the tool calls of one answer, and passes on the words that the visitor will read. */
export const follow = (tools: Tool[], wrote: (text: string) => void) => {
  const parts = new Map<string | number, { name: string; json: string }>();
  let last = '';
  return (key: string | number, more: { name?: string; json?: string }) => {
    const p = parts.get(key) ?? { name: '', json: '' };
    parts.set(key, p);
    if (more.name) p.name = more.name;
    if (more.json) p.json += more.json;
    const field = tools.find((t) => t.name === p.name)?.shows;
    const text = field && soFar(p.json, field)?.trimStart();
    if (!text || text === last) return;
    last = text;
    wrote(text);
  };
};
