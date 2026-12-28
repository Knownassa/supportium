// Things a cursor should never point at: a press there deletes or cancels something, and
// someone who trusts the cursor may press before they read. The bot says so in words and
// offers a person. The same rule runs on the server and in the visitor's own browser.

import type { PageMap, WalkStep } from './types.ts';

/** Words that mean it wherever they stand on a short button, in the languages of many websites. */
const WORDS = new Set((
  'delete deletes deleting erase wipe destroy deactivate terminate revoke uninstall cancel unsubscribe ' +
  // Bangla and Hindi
  'ডিলিট মুছুন মুছে বাতিল নিষ্ক্রিয় हटाएं हटाएँ मिटाएं मिटाएँ रद्द ' +
  // Spanish, Portuguese, French, Italian
  'eliminar borrar cancelar anular excluir apagar supprimer annuler résilier effacer elimina eliminare annulla annullare cancella cancellare disdici disdire ' +
  // German, Dutch, Turkish, Indonesian
  'löschen kündigen stornieren abbrechen verwijderen annuleren opzeggen sil iptal hapus batalkan ' +
  // Russian, Arabic
  'удалить отменить حذف إلغاء الغاء'
).split(' ').map((w) => w.normalize('NFKC')));
/** Languages that put no space between words. */
const JOINED = /删除|刪除|取消|注销|註銷|削除|キャンセル|解約|退会|삭제|취소|해지|탈퇴/;
/** Two words together, where one alone would say nothing. */
const PAIRS = [
  /\b(close|disable|remove|end|leave)\b.{0,14}\b(account|profile|workspace|organi[sz]ation|team|project|store|shop|site|website|domain)\b/,
  /\bremove\b.{0,14}\b(card|payment|bank|member|user|access|device|data|backup|everything|all)\b/,
  /\b(end|stop|quit)\b.{0,14}\b(subscription|membership|plan|trial|service)\b/,
  /\b(clear|reset|discard|empty)\b.{0,10}\b(all|everything|data|history|trash|bin|settings|changes|draft|cart|basket)\b/,
  /\bfactory reset\b|\bdanger zone\b|\bpermanently\b/,
  /অ্যাকাউন্ট.{0,12}বন্ধ/,
];
/** It only tells something: a question, a policy, or that nothing is taken away. */
const TELLS = /[?？؟]\s*$|^(how|what|when|where|why|who|can|could|do|does|is|are|should|about|learn|read|see) |\b(cancel|delete) any ?time\b|^(undo|don'?t|do not|never|keep) |\b(policy|policies|faq|guide|help|terms)\b|\bfrom (the |our |this )?(newsletter|emails?|mailing list)\b/;

/** Does a press on something with this name delete or cancel something? */
export const risky = (label: string) => {
  const said = label.normalize('NFKC').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
  if (!said || TELLS.test(said)) return false;
  if (JOINED.test(said) || PAIRS.some((p) => p.test(said))) return true;
  const words = said.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  // A long name is a sentence about something, unless it opens with the word itself.
  return words.length <= 5 ? words.some((w) => WORDS.has(w)) : WORDS.has(words[0] ?? '');
};

const nameOf = (target: string) => target.replace(/^e\d+\|/, '');
/** What a step points at, when it names it. A CSS selector says nothing, so the page itself is looked at later. */
export const heldBack = (step: Pick<WalkStep, 'target'>, page?: PageMap | null) => {
  const name = nameOf(step.target);
  if (/^[#.[]/.test(name)) return '';
  const item = page?.items.find((i) => i.label === name);
  return item?.careful || risky(name) ? name : '';
};
/** The part of a path that a cursor may walk, and the first thing it stops before. */
export const upTo = (steps: WalkStep[], page?: PageMap | null) => {
  const at = steps.findIndex((s) => heldBack(s, page));
  return at < 0 ? { steps, stop: '' } : { steps: steps.slice(0, at), stop: heldBack(steps[at], page) };
};
/** A walkthrough for where there is no cursor: its comments, one after the other. */
export const stepsInWords = (steps: WalkStep[]) => {
  const said = steps.map((s) => s.say.trim()).filter(Boolean);
  return said.length > 1 ? said.map((s, i) => `${i + 1}. ${s}`).join('\n') : (said[0] ?? '');
};
/** Something on this page that the answer names, and that a cursor stays away from. */
export const namedIn = (text: string, page?: PageMap | null) => {
  const said = text.toLowerCase();
  return page?.items.find((i) => i.careful && said.includes(i.label.toLowerCase()))?.label ?? '';
};
