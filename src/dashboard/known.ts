// Who has logged in on this device, so that switching is one press and a password. Names and emails only.
const KEY = 'supportium:people';
export interface Known { name: string; email: string }

export const known = (): Known[] => {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(all) ? all.filter((p) => typeof p?.email === 'string' && typeof p.name === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
};
const save = (all: Known[]) => {
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage may be blocked */ }
  return all;
};
export const remember = (p: Known) => save([p, ...known().filter((x) => x.email !== p.email)].slice(0, 6));
export const unremember = (email: string) => save(known().filter((x) => x.email !== email));
