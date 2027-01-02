export const set = JSON.parse(document.getElementById('settings').textContent);
export const main = document.getElementById('main');
const note = document.getElementById('note'), count = document.getElementById('count');

export const t = (key, vars = {}) => Object.entries(vars).reduce((text, [k, v]) => text.replaceAll(`{${k}}`, v), set.texts[key] || key);
export const h = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(9).filter(c => c !== null && c !== undefined && c !== false));
  return el;
};
const whole = set.currency === 'KHR';
const format = new Intl.NumberFormat(set.lang, { style: 'currency', currency: set.currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
export const money = cents => format.format(whole ? cents : cents / 100);
export const date = text => new Date(text).toLocaleString(set.lang, { dateStyle: 'medium', timeStyle: 'short' });

let timer;
export const say = (text, error) => {
  note.textContent = text; note.hidden = false; note.className = error ? 'error' : '';
  clearTimeout(timer); timer = setTimeout(() => { note.hidden = true; }, error ? 8000 : 3000);
};
class SignIn extends Error {}
export const api = async (method, path, body) => {
  const from = path.startsWith('//') ? path.slice(1) : set.api + path;
  const answer = await fetch(from, { method, headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  if (answer.status === 401) throw new SignIn();
  const out = answer.status === 204 ? null : await answer.json().catch(() => ({}));
  if (!answer.ok) throw Object.assign(new Error(t(out?.error || 'Something went wrong, try again')), { status: answer.status });
  if (method !== 'GET') document.dispatchEvent(new Event('nz-saved')); // for the bell of notify-api
  return out;
};
// Runs a click: the button waits, an error is shown.
export const run = fn => async event => {
  event.preventDefault();
  const button = event.submitter || (event.currentTarget.matches('button') ? event.currentTarget : null);
  if (button) button.disabled = true;
  try { await fn(event); } catch (error) { failed(error); } finally { if (button) button.disabled = false; }
};
const failed = error => { if (error instanceof SignIn) signIn(); else say(error.message, true); };
const signIn = () => show(t('Sign in'), h('p', {}, t('Sign in to continue.')), set.login && h('a', { class: 'btn primary', href: set.login }, t('Sign in')));
export const show = (title, ...children) => {
  main.replaceChildren(h('h1', {}, title), ...children.flat(9).filter(Boolean));
  document.title = title;
};
// blank: an image icon, for an option without a picture.
export const blank = () => h('span', { class: 'pic blank', 'aria-hidden': 'true' });
export const picture = (url, name, width = 400) => {
  if (!url) return h('span', { class: 'pic', 'aria-hidden': 'true' }, [...(name || '?')][0].toUpperCase());
  const small = set.files && url.startsWith(set.files + '/') ? `${url}?w=${width}` : url;
  return h('img', { class: 'pic', src: small, alt: name, loading: 'lazy' });
};
// tip: a "?" that opens an explanation.
let tips = 0;
export const tip = (...texts) => {
  const id = 'tip' + ++tips;
  return [' ', h('button', { type: 'button', class: 'q', popovertarget: id, 'aria-label': t('Help') }, '?'), h('div', { id, class: 'tip', popover: 'auto' }, texts.map(text => h('p', {}, text)))];
};
// box: a panel with a grey head.
export const box = (title, ...children) => h('section', { class: 'panel' }, h('h2', {}, title), h('div', { class: 'in' }, children));
let guest = false;
document.addEventListener('click', event => {
  const lang = event.target.closest?.('[data-lang]')?.dataset.lang;
  if (lang) fetch(set.lang_api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang }) }).then(() => location.reload());
});
const showCount = n => { count.textContent = n; count.hidden = !n; try { localStorage.nzCart = guest ? 'g' + n : n; } catch { /* no storage */ } globalThis.nzOrders?.(); };
// showOrders: how many orders are on the way; kept for the pages of storefront-ui.
const showOrders = () => api('GET', '/orders?limit=50').then(({ items }) => {
  const n = items.filter(o => !['delivered', 'returned', 'cancelled'].includes(o.status)).length;
  document.getElementById('open').textContent = n; document.getElementById('orders').hidden = !n;
  try { localStorage.nzOrders = n + ' ' + Date.now(); } catch { /* no storage */ }
}, () => {});
export const more = (load, box, row) => {
  const button = h('button', { class: 'more', type: 'button', onclick: run(async () => { await add(); }) }, t('Show more'));
  let cursor = '';
  const add = async () => {
    const page = await load(cursor);
    box.append(...page.items.map(row));
    cursor = page.next; button.hidden = !cursor;
    return box.childElementCount;
  };
  return { button, add };
};

// The pages for products: here, or in storefront-ui.
const home = set.store || '#/', link = (kind, slug) => (set.store || '#/') + kind + '/' + encodeURIComponent(slug);
const leave = url => { location.replace(url); return () => {}; };
let rights;
export const mayManage = () => rights ??= set.rights ? api('GET', '/' + set.rights) : api('GET', '/admin/orders?limit=1').then(() => ['orders', 'sales', 'products', 'categories', ...(set.coupons ? ['coupons'] : [])]);
let categories;
const loadCategories = async () => categories ??= await api('GET', '/categories');
export const forgetCategories = () => { categories = undefined; };

// The shop of a seller, null for things of the market itself.
const shops = {};
export const shopOf = id => !id || !set.sellers ? Promise.resolve(null) : shops[id] ??= api('GET', `/${set.sellers}/${encodeURIComponent(id)}`).catch(() => null);
export const shopLink = shop => shop && h('a', { href: set.store ? link('s', shop.slug) : null }, shop.name);
const cost = (now, was) => [money(now), was > now && [' ', h('s', {}, money(was))]];
const tile = p => h('li', {}, h('a', { href: link('p', p.slug) },
  picture(p.images[0], p.name), h('span', { class: 'price' }, cost(p.price_cents, p.was_cents)), h('span', { class: 'title' }, p.name),
  p.stock < 1 ? h('span', { class: 'bad' }, t('Sold out')) : p.brand && h('span', { class: 'muted' }, p.brand)));
const to = c => link('c', c.slug);
async function shelf({ category = '', q = '', popular = false }) {
  const all = await loadCategories(), now = all.find(c => c.slug === category);
  const inside = all.filter(c => c.parent_id === (now?.id || ''));
  const near = inside.length ? inside : all.filter(c => now && c.parent_id === now.parent_id);
  const link = (href, text, on) => h('a', { href, 'aria-current': on ? 'page' : null }, text);
  const list = h('ul', { class: 'shelf' });
  const query = cursor => new URLSearchParams({ q, category, sort: popular ? 'popular' : '', cursor });
  const pages = more(cursor => api('GET', '/products?' + query(cursor)), list, tile);
  // The front page: one sliding row for each category, then the new products.
  const front = !q && !category && !popular ? inside.slice(0, 6) : [];
  const [found, ...rows] = await Promise.all([pages.add(), ...front.map(async c => [c, (await api('GET', '/products?' + new URLSearchParams({ category: c.slug }))).items])]);
  const title = q ? t('Results for "{q}"', { q }) : now?.name || (popular ? t('Popular') : t('New products'));
  return () => {
    show(title, !q && h('nav', { class: 'cats', 'aria-label': t('Categories') },
      link('#/', t('New'), !now && !popular), link('#/popular', t('Popular'), popular), near.map(c => link(to(c), c.name, c === now))),
    rows.filter(([, items]) => items.length > 3).map(([c, items]) => h('section', { class: 'row-of' }, h('h2', {}, h('a', { href: to(c) }, c.name), h('a', { href: to(c) }, t('All'))), h('ul', { class: 'slide' }, items.slice(0, 16).map(tile)))),
    found ? [list, pages.button] : h('p', { class: 'empty' }, t('Nothing found.')));
    // The title stands right above its products.
    if (found) list.before(main.querySelector('h1'));
  };
}

async function product(slug) {
  const [p, all] = await Promise.all([api('GET', '/products/' + encodeURIComponent(slug)), loadCategories()]), kind = all.find(c => c.id === p.category_id);
  let variant = p.variants.find(v => v.stock > 0) || p.variants[0];
  const price = h('p', { class: 'price' }), state = h('p', { class: 'muted' });
  const quantity = h('input', { class: 'qty', type: 'number', min: 1, value: 1, required: true, 'aria-label': t('Quantity') });
  const buy = h('button', { class: 'primary' }, t('Add to cart'));
  const choose = v => {
    variant = v; price.replaceChildren(...cost(v.price_cents, v.was_cents).flat(9).filter(Boolean)); buy.disabled = v.stock < 1; quantity.max = Math.max(1, Math.min(v.stock, 999));
    state.textContent = [v.stock < 1 ? t('Sold out') : v.stock < 6 ? t('Only {n} left', { n: v.stock }) : t('In stock'), t(v.condition), v.sku].join(', ');
  };
  const first = variant.image || p.images[0], big = h('div', {}, picture(first, p.name, 800));
  const thumbs = p.images.length > 1 && h('div', { class: 'thumbs' }, p.images.map((url, i) => h('button', { type: 'button', 'aria-pressed': String(url === first), 'aria-label': t('Picture {n}', { n: i + 1 }), onclick: () => look(url) }, picture(url, '', 200))));
  const look = url => {
    if (thumbs) [...thumbs.children].forEach((b, i) => b.setAttribute('aria-pressed', String(p.images[i] === url)));
    big.replaceChildren(picture(url, p.name, 800));
  };
  choose(variant);
  return () => { show(p.name, h('p', { class: 'crumbs' }, h('a', { href: '#/' }, t('Products')), kind && [' / ', h('a', { href: to(kind) }, kind.name)]), h('div', { class: 'product' }, h('div', { class: 'look' }, big, thumbs), h('div', {}, h('form', { onsubmit: run(async () => {
    showCount((await api('POST', '/cart', { variant_id: variant.id, quantity: Number(quantity.value) })).quantity);
    say(t('Added to the cart'));
  }) }, p.brand && h('p', { class: 'brand' }, p.brand), price,
  p.variants.length > 1 && h('fieldset', { class: 'options', 'aria-label': t('Options') }, p.variants.map(v => h('label', {}, h('input', { type: 'radio', name: 'variant', checked: v === variant, disabled: v.stock < 1, onchange: () => { choose(v); look(v.image || p.images[0]); } }), v.image ? picture(v.image, '', 200) : p.variants.some(one => one.image) && blank(), v.name || v.sku))),
  state, h('div', { class: 'row buy' }, quantity, buy)), p.description && box(t('Description'), h('p', { class: 'text' }, p.description)),
  Object.keys(p.data).length > 0 && h('table', {}, h('tbody', {}, Object.entries(p.data).map(([k, v]) => h('tr', {}, h('th', {}, t(k)), h('td', {}, String(v))))))
  ))); price.before(main.querySelector('h1')); };
}

async function wishes() {
  const list = h('ul', { class: 'shelf' });
  const pages = more(cursor => api('GET', '/wishes?cursor=' + cursor), list, p => {
    const item = tile(p);
    item.append(h('button', { type: 'button', onclick: run(async () => { await api('DELETE', '/wishes/' + p.id); item.remove(); try { localStorage.nzWishes = JSON.stringify(JSON.parse(localStorage.nzWishes || '[]').filter(id => id !== p.id)); } catch { /* no storage */ } }) }, t('Remove')));
    return item;
  });
  const found = await pages.add();
  return () => show(t('Saved'), found ? [list, pages.button] : h('p', { class: 'empty' }, t('Nothing saved yet.')));
}

async function cart() {
  const now = await api('GET', '/cart');
  const names = Object.fromEntries(await Promise.all([...new Set(now.items.map(i => i.seller_id))].map(async id => [id, await shopOf(id)])));
  const paint = c => {
    showCount(c.quantity);
    if (!c.items.length) return show(t('Cart'), h('p', { class: 'empty' }, t('The cart is empty.')), h('p', { class: 'empty' }, h('a', { class: 'btn', href: home }, t('Look at the products'))));
    const change = (item, quantity) => run(async () => { try { paint(await api('PUT', '/cart/' + item.variant_id, { quantity: quantity() })); } catch (e) { paint(c); throw e; } });
    // Buyers pay to the seller, so each shop has its own order.
    const parts = set.sellers ? Object.entries(Object.groupBy(c.items, i => i.seller_id)) : [['', c.items]];
    show(t('Cart'), parts.map(([seller, items]) => h('div', { class: 'two part' }, parts.length > 1 || names[seller] ? h('h2', {}, names[seller] ? shopLink(names[seller]) : t('Our shop')) : null, h('div', {}, h('table', { class: 'lines' }, h('tbody', {}, items.map(i => h('tr', {},
      h('td', {}, picture(i.image, i.product_name, 200)),
      h('td', {}, h('a', { href: link('p', i.product_slug) }, i.product_name), h('div', { class: 'muted' }, [i.variant_name, money(i.price_cents)].filter(Boolean).join(', ')), i.stock < i.quantity && h('div', { class: 'bad' }, t('Only {n} left', { n: i.stock }))),
      h('td', {}, h('input', { class: 'qty', type: 'number', min: 1, max: 999, value: i.quantity, 'aria-label': t('Quantity') + ' ' + i.product_name, onchange: e => { const n = e.target.valueAsNumber; change(i, () => n)(e); } })),
      h('td', { class: 'num price' }, money(i.price_cents * i.quantity)),
      h('td', {}, h('button', { type: 'button', 'aria-label': t('Remove') + ' ' + i.product_name, onclick: change(i, () => 0) }, '✕'))))))),
    h('div', { class: 'sum' }, h('div', { class: 'stay' }, h('dl', {}, h('dt', { class: 'total' }, t('Subtotal')), h('dd', { class: 'total' }, money(items.reduce((sum, i) => sum + i.price_cents * i.quantity, 0)))), h('a', { class: 'btn primary', href: '#/checkout' + (set.sellers ? '/from/' + encodeURIComponent(seller) : '') }, t('Go to checkout')))))),
      parts.length > 1 && h('p', { class: 'muted' }, t('Each shop sends its own parcel, so you order from each shop.')));
  };
  return () => paint(now);
}

const mapLink = point => h('a', { href: 'https://www.google.com/maps?q=' + encodeURIComponent(point), target: '_blank', rel: 'noopener noreferrer' }, t('See it on the map'));
const parts = [['name', 'Name'], ['phone', 'Phone'], ['line', 'House, street, or a place near it'], ['village', 'Village'], ['commune', 'Commune'], ['district', 'District'], ['province', 'Province'], ['country', 'Country']];
const known = { name: 'name', phone: 'tel', line: 'street-address', district: 'address-level2', province: 'address-level1', country: 'country-name' }; // the browser fills these
async function checkout(won, seller) {
  if (set.id_check) {
    const { status, reason } = await api('GET', '/' + set.id_check);
    if (status !== 'waiting' && status !== 'passed') return () => show(t('First show who you are'), box([t('ID card'), tip(t('Send your ID card one time: front, back and a photo of you. Then you can order at once.'), t('Only our staff sees the pictures. They are encrypted, and deleted after we have looked at them.'))],
      reason && h('p', { class: 'bad' }, reason),
      h('a', { class: 'btn primary', href: `${set.id_page}?back=${encodeURIComponent(location.pathname + location.hash)}#check` }, t('Send my ID card'))));
  }
  const from = won === 'from' && set.sellers ? { seller: seller || '' } : {};
  if (won === 'from') won = undefined;
  const at = won ? '/won/' + encodeURIComponent(won) : ''; // one item at its own price, a route of your app
  const first = won && set.sellers ? await api('POST', at + '/orders?preview=1', { address: {} }).catch(e => { if (e instanceof SignIn) throw e; return null; }) : null;
  const shop = await shopOf(first ? first.seller_id : from.seller), cash = shop?.cash !== false, online = set.online && (shop ? shop.online : won && !first || !set.own_cash);
  const saved = set.addresses ? await api('GET', '/' + set.addresses).catch(() => []) : []; // a guest has none
  const me = set.me && !saved.length ? await api('GET', '/' + set.me).catch(() => null) : null; // a guest has none
  const blank = { name: me && ([me.first_name, me.last_name].filter(Boolean).join(' ') || me.display_name), phone: me?.phone, country: 'Cambodia' };
  const sum = h('dl'), send = h('button', { class: 'primary' }, t('Place the order'));
  let here = saved[0]; // the chosen address, undefined = a new one
  const start = here || blank;
  const fields = parts.map(([name, label], i) => h('label', {}, t(label), name === 'province' && set.provinces ? h('select', { name, required: true }, h('option', { value: '' }, ''), set.provinces.map(p => h('option', { value: p, selected: p === start.province }, t(p)))) : h('input', { name, type: name === 'phone' ? 'tel' : 'text', autocomplete: known[name], placeholder: name === 'line' && t('House 12, Street 271, near the market'), required: i < 3, maxlength: 200, value: start[name] || '' })));
  // The place on the map, for the courier.
  const pin = h('input', { type: 'hidden', name: 'map' }), where = h('p', { class: 'muted', role: 'status' });
  const mark = (point, text) => { pin.value = point || ''; where.replaceChildren(...(pin.value ? [mapLink(point), ' ', h('button', { type: 'button', class: 'link', onclick: () => mark('') }, t('Remove'))] : []), text ? ' ' + text : ''); };
  const locate = set.map_url && h('button', { type: 'button', onclick: run(async () => {
    const { pick } = await import(set.map_url), point = await pick({ point: pin.value });
    if (!point) return;
    const [y, x] = point.split(',').map(Number), far = ([lat, lng]) => Math.hypot(lat - y, (lng - x) * Math.cos(y * Math.PI / 180));
    const [near] = Object.keys(set.places || {}).sort((a, b) => far(set.places[a]) - far(set.places[b])), field = page.elements.province;
    const guess = !field.value && near && far(set.places[near]) < 1.5; // 1.5 degrees, about 160 km
    if (guess) field.value = near;
    mark(point, guess && t('Please check the province.'));
    quote();
  }) }, '📍 ' + t('Pin location'));
  const extra = (set.extra || []).map(name => h('label', {}, set.texts[name] || name[0].toUpperCase() + name.slice(1), h('input', { name: 'data.' + name, maxlength: 200 })));
  let total;
  const read = () => {
    const form = new FormData(page), out = { ...from, address: {}, data: {}, payment: form.get('payment'), note: form.get('note') };
    for (const [name] of parts) out.address[name] = form.get(name).trim();
    if (pin.value) out.address.map = pin.value;
    for (const name of set.extra || []) if (form.get('data.' + name).trim()) out.data[name] = form.get('data.' + name).trim();
    return out;
  };
  let turn = 0;
  const quote = async () => {
    const mine = ++turn; send.disabled = true; total = undefined;
    const full = page.checkValidity(); // else only a first look at the price, the browser shows what is missing
    try {
      const o = await api('POST', at + '/orders?preview=1', read());
      if (mine !== turn) return;
      total = o.total_cents;
      const amount = i => won ? `${i.quantity} × ` : h('input', { class: 'qty', type: 'number', min: 1, max: 999, value: i.quantity, 'aria-label': t('Quantity') + ' ' + i.product_name, onchange: async e => {
        e.stopPropagation();
        const n = e.target.valueAsNumber;
        try { if (n >= 1) showCount((await api('PUT', '/cart/' + i.variant_id, { quantity: n })).quantity); } catch (error) { failed(error); }
        quote();
      } });
      sum.replaceChildren(...[...o.items.map(i => [[amount(i), h('span', {}, `${i.product_name} ${i.variant_name}`)], i.price_cents * i.quantity]), ...o.fees.map(f => [t(f.name), f.cents])].flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, money(b))]), h('dt', { class: 'total' }, t('Total')), h('dd', { class: 'total' }, money(total)));
      send.textContent = t('Place the order') + ', ' + money(total);
      send.disabled = false;
    } catch (e) { if (mine !== turn) return; if (full) failed(e); else send.disabled = false; }
  };
  const guest = set.addresses && document.querySelector('[data-user]')?.hidden !== false;
  const entry = h('div', { hidden: !!here }, h('div', { class: 'pair' }, fields[0], fields[1]), locate && h('div', {}, locate, where), pin, fields[6], fields[2],
    h('details', {}, h('summary', {}, t('Optional') + ': ' + ['District', 'Commune', 'Village'].map(name => t(name)).join(', ')), h('div', { class: 'pair' }, fields[5], fields[4], fields[3], fields[7])), set.addresses && !guest && h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'keep', checked: true }), t('Save this address')));
  const choose = a => {
    here = a; entry.hidden = !!a; mark(a?.map);
    for (const [name] of parts) {
      const field = page.elements[name];
      if (a?.[name] && field.options && ![...field.options].some(o => o.value === a[name])) field.add(new Option(a[name], a[name]));
      field.value = (a || blank)[name] || '';
    }
  };
  const page = h('form', { class: 'two', onchange: quote, onsubmit: run(async () => {
    if (total === undefined) return quote();
    let order;
    const place = () => api('POST', at + '/orders', { ...read(), total_cents: total });
    try {
      order = await place().catch(async e => {
        if (e.status !== 428 || !set.phone) throw e;
        const number = await proveNumber(page.elements.phone.value);
        if (!number) throw e;
        page.elements.phone.value = number;
        return place();
      });
    } catch (e) { if (e.status === 409) setTimeout(quote); throw e; }
    if (!here && page.elements.keep?.checked) api('POST', '/' + set.addresses, { ...read().address, label: '' }).catch(() => {}); // the order is saved already
    if (!won) api('GET', '/cart').then(c => showCount(c.quantity), () => {});
    showOrders();
    if (order.payment === 'online') await pay(order); else location.hash = '#/o/' + order.id;
  }) }, h('div', {}, box(t('Address'),
    saved.length > 0 && [...saved, undefined].map(a => h('label', { class: 'check pick' }, h('input', { type: 'radio', name: 'saved', checked: a === here, onchange: () => choose(a) }), a ? h('span', {}, [a.label, a.name].filter(Boolean).join(', '), h('small', {}, [a.phone, a.line, a.district, t(a.province)].filter(Boolean).join(', '))) : h('span', {}, t('Another address')))),
    entry, h('label', {}, t('Note for the shop') + ' (' + t('Optional') + ')', h('input', { name: 'note', maxlength: 1000 })), extra),
    box(t('Payment'), cash && h('label', { class: 'check pick' }, h('input', { type: 'radio', name: 'payment', value: 'cash', checked: true }), t('Pay when it arrives')),
    online && h('label', { class: 'check pick' }, h('input', { type: 'radio', name: 'payment', value: 'online', checked: !cash }), t('Pay online now')), shop && h('p', { class: 'muted' }, t('You pay to the shop {name}.', { name: shop.name })))),
  h('div', { class: 'sum' }, sum, send));
  if (!won && !(await api('GET', '/cart')).items.some(i => !set.sellers || i.seller_id === from.seller)) return cart();
  return () => {
    show(t('Checkout'), page);
    // The address of an old order can miss something: then the fields are open.
    if (here) { choose(here); entry.hidden = page.checkValidity(); }
    quote();
  };
}
// proveNumber: a small window for the code of a phone number, gives the number or null.
const proveNumber = number => new Promise((resolve, reject) => {
  const text = h('p', {}, t('We send a code, so nobody can order with your number.')), code = h('input', { name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 10, required: true, 'aria-label': t('Code from the message') });
  const bad = h('p', { class: 'bad', role: 'alert' });
  let id;
  const start = async () => {
    bad.textContent = '';
    const out = await api('POST', `/${set.phone}/start`, { phone: number });
    id = out.id;
    text.replaceChildren(...out.link ? [t('Open our Telegram bot, press Start, share your number, then write the code here.'), ' ', h('a', { class: 'btn', href: out.link, target: '_blank', rel: 'noopener' }, t('Open Telegram'))] : [t('We sent a code to {phone}.', { phone: number })]);
  };
  const wrong = e => { bad.textContent = e.message; };
  const close = value => { dialog.close(); dialog.remove(); resolve(value); };
  const dialog = h('dialog', { oncancel: () => close(null) }, h('form', { onsubmit: async e => {
    e.preventDefault(); bad.textContent = '';
    try { close((await api('POST', '/' + set.phone, { id, code: code.value })).phone); } catch (error) { wrong(error); }
  } }, h('h2', {}, t('Is this your phone number?')), text, h('label', {}, t('Code from the message'), code), bad,
  h('div', { class: 'row' }, h('button', { class: 'primary' }, t('Continue')), h('button', { type: 'button', onclick: () => start().catch(wrong) }, t('New code')), h('button', { type: 'button', onclick: () => close(null) }, t('Cancel')))));
  document.body.append(dialog);
  start().then(() => dialog.showModal(), e => { dialog.remove(); reject(e); });
});
const pay = async order => {
  try { location.href = (await api('POST', `/orders/${order.id}/pay`)).url; } catch (e) { location.hash = '#/o/' + order.id; throw e; }
};
export const state = status => h('span', { class: 'state ' + status }, t(status));

async function orders() {
  const body = h('tbody');
  const pages = more(cursor => api('GET', '/orders?cursor=' + cursor), body, o => h('tr', {}, h('td', {}, h('a', { href: '#/o/' + o.id }, o.items.map(i => i.product_name).join(', '))), h('td', { class: 'hide' }, date(o.created_at)), h('td', {}, state(o.status)), h('td', { class: 'num price' }, money(o.total_cents))));
  const found = await pages.add();
  return () => show(t('Orders'), found ? [h('div', { class: 'scroll' }, h('table', {}, body)), pages.button] : h('p', { class: 'empty' }, t('No orders yet.')));
}
const tracking = o => {
  const url = (set.couriers || []).find(c => c.name === o.courier)?.url;
  return o.tracking && [', ', o.courier, ' ', url ? h('a', { href: url.replace('{number}', encodeURIComponent(o.tracking)), target: '_blank', rel: 'noopener' }, o.tracking) : o.tracking];
};
export const details = (o, actions) => h('div', { class: 'two' }, h('div', {}, box(t('Order'),
  h('p', {}, state(o.status), ', ', o.paid_at ? t('paid') : o.pay_ref === 'claimed' ? t('the buyer says it is paid') : t('not paid'), o.refunded_at && [', ', t('money given back')], tracking(o)),
  h('p', {}, o.address.name, ', ', o.address.phone, h('br'), parts.slice(2).map(([k]) => o.address[k]).filter(Boolean).join(', '), o.address.map && [h('br'), mapLink(o.address.map)]), o.note && h('p', {}, o.note), set.invoices && h('p', {}, h('a', { href: `${set.invoices}/${o.id}` }, t('Invoice (PDF)'))),
  Object.entries(o.data).map(([k, v]) => h('p', {}, t(k), ': ', String(v)))),
  box(t('History'), h('table', {}, h('tbody', {}, o.history.map(s => h('tr', {}, h('td', {}, date(s.created_at)), h('td', {}, t(s.status)), h('td', {}, s.note)))))), actions),
h('div', { class: 'sum' }, h('dl', {}, o.items.map(i => [h('dt', {}, `${i.quantity} × ${i.product_name} ${i.variant_name}`), h('dd', {}, money(i.price_cents * i.quantity))]), o.fees.map(f => [h('dt', {}, t(f.name)), h('dd', {}, money(f.cents))]), h('dt', { class: 'total' }, t('Total')), h('dd', { class: 'total' }, money(o.total_cents)))));
async function order(id) {
  const o = await api('GET', '/orders/' + encodeURIComponent(id)), open = o.status === 'pending' && !o.paid_at, shop = await shopOf(o.seller_id);
  const ask = set.got && o.status === 'cancelled' && (await api('GET', `/${set.got}/${o.id}`).catch(() => ({}))).ask;
  const answer = got => run(async e => { await api('POST', `/${set.got}/${o.id}`, { got }); asked.replaceChildren(h('p', {}, t('Thank you.'))); });
  const asked = ask && h('div', {}, h('p', {}, t('The shop cancelled this order. Did you still get it?')), h('div', { class: 'row' }, h('button', { type: 'button', onclick: answer(true) }, t('Yes, I got it')), h('button', { type: 'button', onclick: answer(false) }, t('No'))));
  return () => show(t('Order') + ' ' + o.id.slice(0, 8).toUpperCase(), details(o, [ask ? box(t('One question'), asked) : open && h('div', { class: 'row' },
    o.payment === 'online' && o.pay_ref !== 'claimed' && h('button', { class: 'primary', type: 'button', onclick: run(() => pay(o)) }, t('Pay now')),
    o.pay_ref !== 'claimed' && h('button', { class: 'bad', type: 'button', onclick: run(async () => { if (confirm(t('Cancel this order?'))) { await api('POST', `/orders/${o.id}/cancel`); showOrders(); go(); } }) }, t('Cancel the order'))), shop && box(t('Shop'), h('p', {}, shopLink(shop), o.status === 'delivered' && set.store && [', ', h('a', { href: link('s', shop.slug) + '#reviews' }, t('Rate this shop'))], shop.phone && [', ', h('a', { href: 'tel:' + shop.phone }, shop.phone)]), h('p', { class: 'muted' }, t('Questions, returns and money back: ask the shop.')))]));
}

// view: loads a view, returns the function that shows it.
const view = (page, rest) => ({ '': () => shelf({}), popular: () => shelf({ popular: true }), c: () => shelf({ category: rest[0] }), s: () => shelf({ q: rest[0] }), p: () => product(rest[0]), ...(set.store && { '': () => leave(home), popular: () => leave(home + 'popular'), c: () => leave(link('c', rest[0])), s: () => leave(home + 'search?q=' + encodeURIComponent(rest[0])), p: () => leave(link('p', rest[0])) }), cart, wishes, checkout: () => checkout(...rest), orders, o: () => order(rest[0]),
      admin: async () => (await import('./admin.js')).admin(rest) }[page] || (() => { throw new Error(t('Page not found')); }))();
const way = hash => hash.replace(/^#\/?/, '').split('/').map(part => { try { return decodeURIComponent(part); } catch { return part; } });
// warm: views that are loaded when somebody points at a link, kept for 10 seconds; a change empties it.
const warm = new Map();
const ahead = e => {
  const hash = e.target.closest?.('a[href^="#/"]')?.hash, [page, ...rest] = way(hash || '');
  if (!hash || hash === location.hash || warm.get(hash)?.until > Date.now() || !['cart', 'wishes', 'orders', 'o', 'admin', ...(set.store ? [] : ['', 'popular', 'c', 'p'])].includes(page) || set.staff && page !== 'admin') return;
  const paint = view(page, rest); paint.catch(() => warm.delete(hash));
  warm.set(hash, { paint, until: Date.now() + 10000 });
};
for (const kind of ['pointerover', 'pointerdown', 'focusin']) document.addEventListener(kind, ahead, { passive: true });
document.addEventListener('nz-saved', () => warm.clear());

let visit = 0;
export async function go() {
  const mine = ++visit, [page, ...rest] = way(location.hash);
  document.querySelector('#search input').value = page === 's' ? rest[0] : '';
  if (set.staff && page !== 'admin') { location.replace('#/admin'); return; }
  try {
    const early = warm.get(location.hash);
    warm.delete(location.hash);
    const paint = early?.until > Date.now() && await early.paint.catch(() => null) || await view(page, rest);
    if (mine !== visit) return;
    document.body.className = page === 'admin' ? 'desk' : '';
    paint();
  } catch (error) {
    if (mine !== visit) return;
    if (error instanceof SignIn) signIn(); else show(error.message, h('a', { class: 'btn', href: home }, t('Look at the products')));
  }
}
document.getElementById('search').addEventListener('submit', e => { e.preventDefault(); const q = new FormData(e.target).get('q').trim(); if (set.store) location.href = home + 'search?q=' + encodeURIComponent(q); else location.hash = q ? '#/s/' + encodeURIComponent(q) : '#/'; });
document.querySelector('.skip').addEventListener('click', e => { e.preventDefault(); main.focus(); });
addEventListener('hashchange', () => { go(); scrollTo(0, 0); });
go();
api('GET', '/cart').then(c => { guest = !!c.guest; showCount(c.quantity); showOrders(); for (const el of document.querySelectorAll('[data-user]')) el.hidden = !!c.guest; const enter = document.getElementById('enter'); if (enter) enter.hidden = !c.guest; }, e => { const enter = document.getElementById('enter'); if (e instanceof SignIn && enter) enter.hidden = false; });
if (set.admin) mayManage().then(pages => { const link = document.getElementById('manage'); link.hidden = !pages.length; link.href = pages[0]?.url || '#/admin'; }, () => {});
// A menu closes with a click beside it, a choice, or Escape.
for (const menu of document.querySelectorAll('.mine details')) {
  document.addEventListener('click', e => { if (e.target.closest('summary')?.parentNode !== menu) menu.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.firstElementChild.focus(); } });
}

// Every upload field takes files that are dropped on it; a file next to it does not open and close the page.
const fits = (field, file) => !field.accept || field.accept.split(',').some(a => a.trim().startsWith('.') ? file.name.toLowerCase().endsWith(a.trim()) : new RegExp('^' + a.trim().replace('*', '.*') + '$').test(file.type));
for (const kind of ['dragover', 'dragleave', 'drop']) document.addEventListener(kind, e => {
  if (!e.dataTransfer?.types.includes('Files') || !document.querySelector('[type=file]')) return;
  e.preventDefault();
  const from = e.target.closest ? e.target : e.target.parentElement;
  const place = from?.closest(':is(label,.cover,.face,.pic):has([type=file]:not(:disabled))'), field = place?.querySelector('[type=file]');
  if (!field || field.closest('[hidden]')) return;
  place.classList.toggle('over', kind === 'dragover');
  const files = kind === 'drop' ? [...e.dataTransfer.files].filter(file => fits(field, file)).slice(0, field.multiple ? 99 : 1) : [];
  if (!files.length) return;
  const all = new DataTransfer();
  for (const file of files) all.items.add(file);
  field.files = all.files;
  field.dispatchEvent(new Event('change', { bubbles: true }));
});
