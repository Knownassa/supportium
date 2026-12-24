// Turns the picture an owner picks into a logo and a tab icon. It happens in the browser, so an SVG never leaves it as code.

const sheet = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const pen = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!;

const load = async (file: File) => {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    // An SVG without a size of its own comes in as 0 or very small, and can be drawn at any size.
    const w = img.naturalWidth || 600;
    const h = img.naturalHeight || 600;
    const scale = /svg/.test(file.type) ? 1000 / Math.max(w, h) : Math.min(1, 1400 / Math.max(w, h));
    const c = sheet(w * scale, h * scale);
    pen(c).drawImage(img, 0, 0, c.width, c.height);
    return c;
  } catch {
    throw new Error('That picture could not be opened. Try a PNG, a JPG or an SVG.');
  } finally {
    URL.revokeObjectURL(src);
  }
};

/** Cuts off what is empty around it: clear, or the same colour as the corner. */
const trim = (c: HTMLCanvasElement) => {
  const { data } = pen(c).getImageData(0, 0, c.width, c.height);
  const [r, g, b, a] = data;
  const empty = (i: number) => data[i + 3] < 12 || (a > 250 && Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 24);
  let [l, t, right, bottom] = [c.width, c.height, -1, -1];
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (!empty((y * c.width + x) * 4)) { l = Math.min(l, x); right = Math.max(right, x); t = Math.min(t, y); bottom = y; }
  if (right < 0) return c;
  // A logo on a coloured plate keeps the plate. Only clear and near-white edges go.
  if (a > 250 && Math.min(r, g, b) < 235) return c;
  const out = sheet(right - l + 1, bottom - t + 1);
  pen(out).drawImage(c, -l, -t);
  // A white background would show as a box, so it is made clear where it touches the edge.
  if (a > 250) clear(out);
  return out;
};
const clear = (c: HTMLCanvasElement) => {
  const x = pen(c);
  const img = x.getImageData(0, 0, c.width, c.height);
  const { data } = img;
  const white = (p: number) => Math.min(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]) > 238 && data[p * 4 + 3] > 0;
  const todo: number[] = [];
  for (let i = 0; i < c.width; i++) todo.push(i, (c.height - 1) * c.width + i);
  for (let i = 0; i < c.height; i++) todo.push(i * c.width, (i + 1) * c.width - 1);
  while (todo.length) {
    const p = todo.pop()!;
    if (!white(p)) continue;
    data[p * 4 + 3] = 0;
    const col = p % c.width;
    if (col) todo.push(p - 1);
    if (col < c.width - 1) todo.push(p + 1);
    if (p >= c.width) todo.push(p - c.width);
    if (p < c.width * (c.height - 1)) todo.push(p + c.width);
  }
  x.putImageData(img, 0, 0);
};

const fit = (c: HTMLCanvasElement, w: number, h: number) => {
  const k = Math.min(1, w / c.width, h / c.height);
  const out = sheet(c.width * k, c.height * k);
  const x = pen(out);
  x.imageSmoothingQuality = 'high';
  x.drawImage(c, 0, 0, out.width, out.height);
  return out;
};

/** Many logos are a mark with the name behind it. This finds where the mark ends. */
const markEnd = (c: HTMLCanvasElement) => {
  const { data } = pen(c).getImageData(0, 0, c.width, c.height);
  const need = Math.max(2, c.height * 0.07);
  let run = 0;
  for (let x = Math.round(c.height * 0.45); x < Math.min(c.width, c.height * 1.7); x++) {
    let full = false;
    for (let y = 0; y < c.height && !full; y++) full = data[(y * c.width + x) * 4 + 3] > 24;
    run = full ? 0 : run + 1;
    if (run >= need) return x - run + 1;
  }
  return 0;
};

const square = (c: HTMLCanvasElement, w = c.width) => {
  const out = sheet(128, 128);
  const k = 128 / Math.max(w, c.height);
  const x = pen(out);
  x.imageSmoothingQuality = 'high';
  x.drawImage(c, 0, 0, w, c.height, (128 - w * k) / 2, (128 - c.height * k) / 2, w * k, c.height * k);
  return out.toDataURL('image/png');
};
const url = (c: HTMLCanvasElement, most: number) => {
  for (let now = c; ; now = fit(now, now.width * 0.8, now.height * 0.8)) {
    const png = now.toDataURL('image/png');
    if (png.length < most) return png;
    const webp = now.toDataURL('image/webp', 0.9);
    if (/^data:image\/webp/.test(webp) && webp.length < most) return webp;
  }
};

/** The icon stays empty when the logo is one long word. The first letter stands in for it then. */
export const makeLogo = async (file: File) => {
  const c = trim(await load(file));
  const wide = c.width / c.height;
  const end = wide > 1.5 ? markEnd(c) : 0;
  return { logo: url(fit(c, 720, 200), 110_000), icon: end ? square(c, end) : wide > 1.5 ? '' : square(c), wide: wide > 2.2 };
};
export const makeIcon = async (file: File) => square(trim(await load(file)));

const light = (r: number, g: number, b: number) => {
  const f = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
/** Would much of the logo be hard to see on this colour? */
export const hides = async (logo: string, color: string) => {
  if (!logo) return false;
  const img = new Image();
  img.src = logo;
  await img.decode();
  const c = sheet(img.naturalWidth / 4, img.naturalHeight / 4);
  pen(c).drawImage(img, 0, 0, c.width, c.height);
  const { data } = pen(c).getImageData(0, 0, c.width, c.height);
  const n = parseInt(color.slice(1), 16);
  const back = light(n >> 16, (n >> 8) & 255, n & 255);
  let [all, lost] = [0, 0];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    all++;
    const l = light(data[i], data[i + 1], data[i + 2]);
    if ((Math.max(l, back) + 0.05) / (Math.min(l, back) + 0.05) < 2.2) lost++;
  }
  return all > 0 && lost / all > 0.22;
};
