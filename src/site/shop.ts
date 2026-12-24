// Nouka Prints: a made-up photo lab, so a bot has a real page to walk around on.

const scene = (sky: string, far: string, near: string, sun: string, extra = '') =>
  `<svg viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="120" height="90" fill="${sky}"/><circle cx="84" cy="30" r="11" fill="${sun}"/><path d="M0 52c18-14 34-16 52-6s40 6 68-8v52H0Z" fill="${far}"/><path d="M0 66c26-8 46-2 66 0s38-2 54-8v32H0Z" fill="${near}"/>${extra}</svg>`;
const BOAT = '<path d="M38 66h34l-7 9H46Z" fill="#fff"/><path d="M55 44v21H42Z" fill="#fff" opacity=".92"/><path d="M57 48v17h10Z" fill="#fff" opacity=".7"/>';
const PHOTO = {
  river: scene('#ffd9b0', '#e08a63', '#28548a', '#fff3d6', BOAT),
  tea: scene('#cfeaf5', '#7fb77e', '#2f7d57', '#fff', ''),
  night: scene('#26315f', '#3b4a8c', '#141c3c', '#ffe8a8', BOAT),
  field: scene('#ffe9a8', '#e7b93c', '#9a7a18', '#ff8a5c', ''),
};

type View = 'Orders' | 'Albums' | 'Addresses' | 'Payments';
const TABS: View[] = ['Orders', 'Albums', 'Addresses', 'Payments'];
// What the shop says about its own menu. The bot's tour uses these words.
const SAYS: Record<View, string> = {
  Orders: 'Every order you placed, with its tracking and receipts.',
  Albums: 'Your photos live here. Pick a set and turn it into a book.',
  Addresses: 'Where we post your orders. Change one before printing starts.',
  Payments: 'Invoices to download, and how you pay.',
};

export const shopCss = `
.shop{--blue:#2140c9;min-height:100%;background:#fff;color:#171c2e;font:400 16px/1.55 "Plus Jakarta Sans Variable","Plus Jakarta Sans",system-ui,sans-serif;color-scheme:light}
.shop *{box-sizing:border-box;min-width:0}.shop button,.shop input{font:inherit;color:inherit}.shop button{cursor:pointer}
.shop :focus-visible{outline:2.5px solid var(--blue);outline-offset:2px}
.shop .mast{background:var(--blue);color:#fff}.shop .in{max-width:1060px;margin:auto;padding-inline:clamp(18px,4vw,40px)}
.shop .mast .in{display:flex;flex-wrap:wrap;align-items:center;gap:6px 28px;padding-block:14px}
.shop .logo{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:750;letter-spacing:-.02em;white-space:nowrap}.shop .logo svg{width:34px;height:30px}
.shop nav{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none}.shop nav button{min-height:42px;padding:0 15px;border:0;border-radius:21px;background:none;color:#fff;font-weight:600}.shop nav button:hover{background:rgba(255,255,255,.14)}.shop nav [aria-current]{background:#fff!important;color:var(--blue)}
.shop h1{margin:0 0 4px;font-size:clamp(28px,4vw,38px);line-height:1.1;letter-spacing:-.025em}.shop h2{margin:0;font-size:18px}.shop p{margin:0}
.shop .body{padding-block:clamp(28px,5vw,52px) 130px}.shop .dim{color:#5a6178}
.shop .btn{display:inline-flex;align-items:center;min-height:42px;padding:0 17px;border:1.5px solid #cfd5e6;border-radius:21px;background:#fff;font-weight:600}.shop .btn:hover{border-color:var(--blue)}.shop .btn.key{background:var(--blue);border-color:var(--blue);color:#fff}
.shop .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.shop .order{display:grid;grid-template-columns:200px 1fr;gap:24px;padding:26px 0;border-top:1px solid #e3e7f1}.shop .order:first-of-type{margin-top:24px}
.shop .print{border:9px solid #fff;box-shadow:0 0 0 1px #e3e7f1,0 8px 22px rgba(23,28,46,.13);aspect-ratio:4/3;overflow:hidden;align-self:start}.shop .print svg{display:block;width:100%;height:100%}
.shop .tagline{display:inline-block;margin:8px 0 0;padding:3px 11px;border-radius:12px;background:#e6ebff;color:#1a309a;font-size:14px;font-weight:650}.shop .tagline.done{background:#def5e6;color:#13603a}
.shop .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:28px;margin-top:26px}.shop .grid b{display:block;margin-top:12px}
.shop .rowx{display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;padding:20px 0;border-top:1px solid #e3e7f1}.shop .rowx:first-of-type{margin-top:24px}
.shop form{display:grid;gap:14px;max-width:460px;margin-top:22px}.shop label{display:grid;gap:4px;font-weight:600}.shop input{min-height:46px;padding:0 14px;border:1.5px solid #cfd5e6;border-radius:12px;font-size:16px;font-weight:400}
.shop .said{margin-top:18px;padding:12px 16px;border-radius:14px;background:#def5e6;color:#13603a;font-weight:600}
@media(max-width:560px){.shop .order{grid-template-columns:104px 1fr;gap:16px}.shop .print{border-width:5px}}
`;

export const mountShop = (el: HTMLElement) => {
  let view: View = 'Orders';
  let editing: 'home' | 'new' | false = false;
  let said = '';
  const others: { street: string; city: string }[] = [];
  const address = { street: '14 Lake Road', city: 'Dhaka', postcode: '1209' };
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const note = () => (said ? `<p class="said" role="status">${said}</p>` : '');

  const views: Record<View, () => string> = {
    Orders: () => `<h1>Your orders</h1><p class="dim">Two orders this month.</p>${note()}
      <article class="order"><div class="print">${PHOTO.river}</div><div><h2>Framed print, 8 × 10</h2><p class="dim">Order N-1042, placed 19 December</p><span class="tagline">Printing now</span>
        <div class="acts"><button class="btn" data-do="Your tracking link arrives by email when the parcel leaves.">Track parcel</button><button class="btn" data-do="N-1042 is still yours. This is an example shop, so nothing was cancelled.">Cancel order</button></div></div></article>
      <article class="order"><div class="print">${PHOTO.tea}</div><div><h2>Album, 24 pages</h2><p class="dim">Order N-1017, placed 2 December</p><span class="tagline done">Delivered 9 December</span>
        <div class="acts"><button class="btn" data-do="Here it would open a receipt with no prices on it.">Gift receipt</button><button class="btn" data-do="Added to your basket.">Order again</button></div></div></article>`,
    Albums: () => `<h1>Your albums</h1><p class="dim">Pick one to turn into a book.</p>${note()}<div class="grid">${([['River in winter', 'river', 42], ['Sreemangal', 'tea', 118], ['Night ferry', 'night', 27], ['Mustard fields', 'field', 63]] as const)
      .map(([n, p, c]) => `<div><div class="print">${PHOTO[p]}</div><b>${n}</b><span class="dim">${c} photos</span></div>`).join('')}</div><div class="acts" style="margin-top:28px"><button class="btn key" data-do="This is an example shop, so there is nothing to upload to.">Upload photos</button></div>`,
    Addresses: () => editing === 'new'
      ? `<h1>Add an address</h1><p class="dim">For a gift, or for the office.</p><form><label>Who is it for?<input name="who" required autocomplete="off"></label><label>Street<input name="street" required autocomplete="off"></label><label>City<input name="city" required autocomplete="off"></label><label>Email for tracking<input name="email" type="email" required autocomplete="off"></label><div class="acts"><button class="btn key" type="submit">Add address</button><button class="btn" type="button" data-back>Never mind</button></div></form>`
      : editing
      ? `<h1>Edit home address</h1><form><label>Street<input name="street" required value="${esc(address.street)}"></label><label>City<input name="city" required value="${esc(address.city)}"></label><label>Postcode<input name="postcode" required value="${esc(address.postcode)}"></label><div class="acts"><button class="btn key" type="submit">Save address</button><button class="btn" type="button" data-back>Never mind</button></div></form>`
      : `<h1>Your addresses</h1><p class="dim">We post your orders here.</p>${note()}<div class="rowx"><div><h2>Home</h2><p class="dim">${esc(address.street)}, ${esc(address.city)} ${esc(address.postcode)}</p></div><button class="btn" data-edit="home">Edit home address</button></div>${others.map((o) => `<div class="rowx"><div><h2>Another address</h2><p class="dim">${esc(o.street)}, ${esc(o.city)}</p></div></div>`).join('')}<div class="acts"><button class="btn" data-edit="new">Add another address</button></div>`,
    Payments: () => `<h1>Payments</h1><p class="dim">Invoices and how you pay.</p>${note()}<div class="rowx"><div><h2>Invoice for N-1042</h2><p class="dim">19 December, 2,400 taka</p></div><button class="btn" data-do="Here it would save a PDF.">Download invoice</button></div><div class="rowx"><div><h2>Wallet</h2><p class="dim">Used for your last two orders</p></div><button class="btn" data-do="In a real shop you would pick another way to pay here.">Change payment method</button></div>`,
  };
  const draw = () => {
    el.innerHTML = `<div class="shop"><div class="mast"><div class="in"><div class="logo"><svg viewBox="0 0 40 34" fill="#fff"><path d="M3 22h34l-6 10H9Z"/><path d="M20 2v17H7Z"/><path d="M22 7v12h10Z" opacity=".75"/></svg>Nouka Prints</div><nav aria-label="Shop">${TABS.map((t) => `<button data-tab="${t}" data-supportium-say="${SAYS[t]}"${t === view ? ' aria-current="page"' : ''}>${t}</button>`).join('')}</nav></div></div><div class="in body">${views[view]()}</div></div>`;
  };
  el.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.tab) {
      view = b.dataset.tab as View;
      editing = false;
      said = '';
    } else if ('edit' in b.dataset) {
      editing = b.dataset.edit === 'new' ? 'new' : 'home';
      said = '';
    } else if ('back' in b.dataset) editing = false;
    else if (b.dataset.do) said = b.dataset.do;
    else return;
    draw();
  });
  el.addEventListener('submit', (e) => {
    e.preventDefault();
    const typed = Object.fromEntries([...new FormData(e.target as HTMLFormElement)].map(([k, v]) => [k, String(v)]));
    if (editing === 'new') others.push({ street: typed.street, city: typed.city });
    else Object.assign(address, typed);
    said = editing === 'new' ? 'Address added.' : 'Address saved. Orders that are not printed yet use it from now on.';
    editing = false;
    draw();
  });
  draw();
};
