// A checksum says whether two files are exactly the same, down to the last bit, without looking at what is in them.

/** SHA-256, the one that sha256sum and virus databases use. Empty where the browser has no way to work it out, such as on plain http. */
export const sumOf = async (data: Uint8Array): Promise<string> => {
  if (!globalThis.crypto?.subtle) return '';
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data as BufferSource))].map((b) => b.toString(16).padStart(2, '0')).join('');
};
export const isSum = (s: string) => /^[0-9a-f]{64}$/.test(s);
