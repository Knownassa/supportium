// Skills travel as SKILL.md files: a short header, then the steps. The header names
// match the common agent skill format, so skills written elsewhere can be brought in.

import type { Skill } from './types.ts';

export const printSkill = (s: Skill) => {
  const extra = { walkthrough: s.walkthrough, form: s.form, action: s.action };
  const has = s.walkthrough.length || s.form.length || s.action;
  return [
    '---',
    `name: ${s.name}`,
    `description: ${s.when.replace(/\n/g, ' ')}`,
    '---',
    '',
    s.steps,
    ...(has ? ['', '```supportium', JSON.stringify(extra, null, 2), '```'] : []),
    '',
  ].join('\n');
};

export const parseSkill = (file: string): Record<string, unknown> => {
  const m = file.replace(/\r/g, '').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const head: Record<string, string> = {};
  for (const line of (m?.[1] ?? '').split('\n')) {
    const kv = line.match(/^(\w[\w-]*):\s*(.*)$/);
    if (kv) head[kv[1].toLowerCase()] = kv[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  let steps = (m?.[2] ?? file).trim();
  let extra: Record<string, unknown> = {};
  const block = steps.match(/\n?```supportium\n([\s\S]*?)\n```\s*$/);
  if (block) {
    steps = steps.slice(0, block.index).trim();
    try {
      extra = JSON.parse(block[1]);
    } catch {
      // Keep the words even if the extras are damaged.
    }
  }
  return { ...extra, name: head.name ?? steps.match(/^#\s+(.+)$/m)?.[1] ?? '', when: head.description ?? '', steps };
};
