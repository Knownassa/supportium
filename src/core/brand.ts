// The business's own look: its logo, its icon and its colour.
import { inkOn } from './face.ts';
import type { Brand, Settings } from './types.ts';

export const NO_BRAND: Brand = { logo: '', icon: '', color: '#c6de41', line: '' };
/** What was set for the help center before 1.6 counts until the owner sets a brand. */
export const brandOf = (s: Settings): Brand => s.brand ?? { ...NO_BRAND, logo: s.help?.logo ?? '', icon: s.help?.logo ?? '', color: s.help?.color ?? NO_BRAND.color };

/** The main colour of every chat. Until the owner picks one, it is the colour of the bot that opens it. */
export const chatColor = (s: Settings, bot: { color: string }) => s.brand?.color ?? s.help?.color ?? bot.color;

/** The first letter on the brand's colour, for tabs, until there is an icon. */
export const letterIcon = (name: string, color: string) => {
  const first = ([...name.trim()][0] ?? 'S').toUpperCase().replace(/[<>&"]/g, 'S');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="${color}" d="M20 0h24a20 20 0 0 1 20 20v37a7 7 0 0 1-7 7H20A20 20 0 0 1 0 44V20A20 20 0 0 1 20 0Z"/><text x="32" y="45" text-anchor="middle" font-family="Plus Jakarta Sans,system-ui,sans-serif" font-size="37" font-weight="800" fill="${inkOn(color)}">${first}</text></svg>`;
};
