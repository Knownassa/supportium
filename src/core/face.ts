// The Supportium face: a robot looking out of a speech bubble. Every bot wears it in its own colour.

/** Black or white, whichever reads better on this colour. */
export const inkOn = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#071c21' : '#ffffff';
};

/** Too close to tell apart when one lies on the other. */
export const near = (a: string, b: string) => {
  const [x, y] = [a, b].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  return Math.hypot(...x.map((v, i) => v - y[i])) < 70;
};

/** The first letters of a name, for someone without a picture. */
export const initials = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? [words[0], words.at(-1)!] : words).map((w) => [...w][0]).join('').toUpperCase() || '?';
};

const safe = (color: string) => (/^#[0-9a-f]{6}$/i.test(color) ? color : '#c6de41');

export const faceSvg = (color: string) => {
  const c = safe(color);
  return `<svg class="face" viewBox="7 6.5 38 39.5" aria-hidden="true" focusable="false"><g fill="${c}"><path d="M33.1 39.8H21.6c-4.6 0-8.7-3.2-9.8-7.8-.4-1.6-.4-3.3 0-4.9 1.1-4.6 5.2-7.8 9.8-7.8h11.5c4.6 0 8.7 3.2 9.8 7.8.4 1.6.4 3.3 0 4.9-1.1 4.6-5.2 7.8-9.8 7.8Z"/><path d="M43.2 29.2s.4 13.6-10.3 15.3c-.5.1-.8-.6-.4-.9 1-1 1.9-2.4.7-4.4-1.3-2.1 2-.1 2.8-1s2.3-2.5 3.2-4.3 4-4.7 4-4.7Z"/><path d="m29.6 14.3-1.1-.9c-.4-.4-.6-1-.5-1.6l.7-3.1c.1-.4-.4-.6-.6-.3l-3 4c-.5.6-.4 1.6.2 2.1l1.1 1.2c.4.4.5 1 .3 1.6l-.6 1.1c-.2.4.2.7.5.5l3-2.5c.7-.5.7-1.5 0-2.1Z"/></g><path fill="#0b2328" d="M27.9 38.2h-9.8c-4.1 0-7.8-2.7-8.8-6.6-.3-1.4-.3-2.8 0-4.2 1-3.9 4.7-6.6 8.8-6.6h9.8c4.1 0 7.8 2.7 8.8 6.6.3 1.4.3 2.8 0 4.2-1 3.9-4.7 6.6-8.8 6.6Z"/><g class="eyes"><rect x="13.1" y="25.5" width="5.9" height="8.1" rx="2.95" fill="${c}"/><rect x="24.6" y="25.5" width="5.9" height="8.1" rx="2.95" fill="${c}"/></g></svg>`;
};
