/** The part of an address a browser names when it loads the chat, or nothing when it is no website. */
export const originOf = (address: string) => {
  try {
    const u = new URL(/^https?:\/\//.test(address.trim()) ? address.trim() : `https://${address.trim()}`);
    return /^[^.]+$/.test(u.hostname) && u.hostname !== 'localhost' ? '' : u.origin;
  } catch {
    return '';
  }
};

/** A website with and without www, because visitors come through both. */
export const bothOrigins = (address: string) => {
  const origin = originOf(address);
  if (!origin) return [];
  const [scheme, host] = origin.split('//');
  if (host.startsWith('www.')) return [origin, `${scheme}//${host.slice(4)}`];
  const parts = host.split('.');
  const whole = parts.length === 2 || (parts.length === 3 && /^(com?|net|org|edu|gov|ac)$/.test(parts[1]) && parts[2].length === 2);
  return whole && /[a-z]$/.test(host) ? [origin, `${scheme}//www.${host}`] : [origin];
};
