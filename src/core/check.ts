// Small checks for what comes in from outside.

/** A request that cannot be done, with words for the one who asked. */
export class Refuse extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const text = (v: unknown, max: number, name: string, required = false) => {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') throw new Refuse(400, `${name} should be text.`);
  const s = v.trim();
  if (required && !s) throw new Refuse(400, `${name} is empty.`);
  if (s.length > max) throw new Refuse(400, `${name} is too long. The most is ${max} characters.`);
  return s;
};
export const list = <T>(v: unknown, max: number, each: (x: any) => T): T[] => (Array.isArray(v) ? v.slice(0, max).map(each) : []);
export const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});
export const isEmail = (s: string) => /^\S+@\S+\.\S+$/.test(s);

/** A short mark of a text: the same words give the same mark. */
export const markOf = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  return `${s.length}:${h.toString(36)}`;
};
