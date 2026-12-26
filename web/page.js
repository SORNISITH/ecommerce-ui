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
export const picture = (url, name, width = 400) => {
  if (!url) return h('span', { class: 'pic', 'aria-hidden': 'true' }, [...(name || '?')][0].toUpperCase());
  const small = set.files && url.startsWith(set.files + '/') ? `${url}?w=${width}` : url;
  return h('img', { class: 'pic', src: small, alt: name, loading: 'lazy' });
};
// box: a panel with a grey head.
export const box = (title, ...children) => h('section', { class: 'panel' }, h('h2', {}, title), h('div', { class: 'in' }, children));
const showCount = n => { count.textContent = n; count.hidden = !n; };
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

const tile = p => h('li', {}, h('a', { href: link('p', p.slug) },
  picture(p.images[0], p.name), h('span', { class: 'price' }, money(p.price_cents)), h('span', { class: 'title' }, p.name),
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
    variant = v; price.textContent = money(v.price_cents); buy.disabled = v.stock < 1; quantity.max = Math.max(1, Math.min(v.stock, 999));
    state.textContent = [v.stock < 1 ? t('Sold out') : v.stock < 6 ? t('Only {n} left', { n: v.stock }) : t('In stock'), t(v.condition), v.sku].join(', ');
  };
  const big = h('div', {}, picture(p.images[0], p.name, 800));
  const thumbs = p.images.length > 1 && h('div', { class: 'thumbs' }, p.images.map((url, i) => h('button', { type: 'button', 'aria-pressed': String(!i), 'aria-label': t('Picture {n}', { n: i + 1 }), onclick: e => {
    for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    big.replaceChildren(picture(url, p.name, 800));
  } }, picture(url, '', 200))));
  choose(variant);
  return () => { show(p.name, h('p', { class: 'crumbs' }, h('a', { href: '#/' }, t('Products')), kind && [' / ', h('a', { href: to(kind) }, kind.name)]), h('div', { class: 'product' }, h('div', { class: 'look' }, big, thumbs), h('div', {}, h('form', { onsubmit: run(async () => {
    showCount((await api('POST', '/cart', { variant_id: variant.id, quantity: Number(quantity.value) })).quantity);
    say(t('Added to the cart'));
  }) }, p.brand && h('p', { class: 'brand' }, p.brand), price,
  p.variants.length > 1 && h('fieldset', { class: 'options', 'aria-label': t('Options') }, p.variants.map(v => h('label', {}, h('input', { type: 'radio', name: 'variant', checked: v === variant, disabled: v.stock < 1, onchange: () => choose(v) }), v.name || v.sku))),
  state, h('div', { class: 'row buy' }, quantity, buy)), p.description && box(t('Description'), h('p', { class: 'text' }, p.description)),
  Object.keys(p.data).length > 0 && h('table', {}, h('tbody', {}, Object.entries(p.data).map(([k, v]) => h('tr', {}, h('th', {}, t(k)), h('td', {}, String(v))))))
  ))); price.before(main.querySelector('h1')); };
}

async function cart() {
  const now = await api('GET', '/cart');
  const paint = c => {
    showCount(c.quantity);
    if (!c.items.length) return show(t('Cart'), h('p', { class: 'empty' }, t('The cart is empty.')), h('p', { class: 'empty' }, h('a', { class: 'btn', href: home }, t('Look at the products'))));
    const change = (item, quantity) => run(async () => { try { paint(await api('PUT', '/cart/' + item.variant_id, { quantity: quantity() })); } catch (e) { paint(c); throw e; } });
    show(t('Cart'), h('div', { class: 'two' }, h('div', {}, h('table', { class: 'lines' }, h('tbody', {}, c.items.map(i => h('tr', {},
      h('td', {}, picture(i.image, i.product_name, 200)),
      h('td', {}, h('a', { href: link('p', i.product_slug) }, i.product_name), h('div', { class: 'muted' }, [i.variant_name, money(i.price_cents)].filter(Boolean).join(', ')), i.stock < i.quantity && h('div', { class: 'bad' }, t('Only {n} left', { n: i.stock }))),
      h('td', {}, h('input', { class: 'qty', type: 'number', min: 1, max: 999, value: i.quantity, 'aria-label': t('Quantity') + ' ' + i.product_name, onchange: e => { const n = e.target.valueAsNumber; change(i, () => n)(e); } })),
      h('td', { class: 'num price' }, money(i.price_cents * i.quantity)),
      h('td', {}, h('button', { type: 'button', 'aria-label': t('Remove') + ' ' + i.product_name, onclick: change(i, () => 0) }, '✕'))))))),
    h('div', { class: 'sum' }, h('dl', {}, h('dt', { class: 'total' }, t('Subtotal')), h('dd', { class: 'total' }, money(c.subtotal_cents))), h('a', { class: 'btn primary', href: '#/checkout' }, t('Go to checkout')))));
  };
  return () => paint(now);
}

const parts = [['name', 'Name'], ['phone', 'Phone'], ['line', 'House and street'], ['village', 'Village'], ['commune', 'Commune'], ['district', 'District'], ['province', 'Province'], ['country', 'Country']];
async function checkout(won) {
  const at = won ? '/won/' + encodeURIComponent(won) : ''; // one item at its own price, a route of your app
  const saved = set.addresses ? await api('GET', '/' + set.addresses).catch(e => { if (e instanceof SignIn) throw e; return []; }) : [];
  const sum = h('dl'), send = h('button', { class: 'primary' }, t('Place the order'));
  const fields = parts.map(([name, label], i) => h('label', {}, t(label), h('input', { name, required: i < 3, maxlength: 200, value: saved[0]?.[name] ?? (name === 'country' ? 'Cambodia' : '') })));
  const extra = (set.extra || []).map(name => h('label', {}, set.texts[name] || name[0].toUpperCase() + name.slice(1), h('input', { name: 'data.' + name, maxlength: 200 })));
  let total;
  const read = () => {
    const form = new FormData(page), out = { address: {}, data: {}, payment: form.get('payment'), note: form.get('note') };
    for (const [name] of parts) out.address[name] = form.get(name).trim();
    for (const name of set.extra || []) if (form.get('data.' + name).trim()) out.data[name] = form.get('data.' + name).trim();
    return out;
  };
  let turn = 0;
  const quote = async () => {
    const mine = ++turn; send.disabled = true; total = undefined;
    if (!page.checkValidity()) { send.disabled = false; return; } // the browser shows what is missing
    try {
      const o = await api('POST', at + '/orders?preview=1', read());
      if (mine !== turn) return;
      total = o.total_cents;
      sum.replaceChildren(...[...o.items.map(i => [`${i.quantity} × ${i.product_name} ${i.variant_name}`, i.price_cents * i.quantity]), ...o.fees.map(f => [t(f.name), f.cents])].flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, money(b))]), h('dt', { class: 'total' }, t('Total')), h('dd', { class: 'total' }, money(total)));
      send.disabled = false;
    } catch (e) { if (mine === turn) failed(e); }
  };
  const page = h('form', { class: 'two', onchange: quote, onsubmit: run(async () => {
    if (total === undefined) return quote();
    let order;
    try { order = await api('POST', at + '/orders', { ...read(), total_cents: total }); } catch (e) { if (e.status === 409) setTimeout(quote); throw e; }
    if (!won) showCount(0);
    if (order.payment === 'online') await pay(order); else location.hash = '#/o/' + order.id;
  }) }, h('div', {}, box(t('Address'),
    saved.length > 1 && h('label', {}, t('Saved addresses'), h('select', { onchange: e => { for (const [name] of parts) page.elements[name].value = saved[e.target.value][name]; } }, saved.map((a, i) => h('option', { value: String(i) }, [a.label, a.line].filter(Boolean).join(', '))))),
    fields.slice(0, 3), h('div', { class: 'pair' }, fields.slice(3)), h('label', {}, t('Note for the shop'), h('input', { name: 'note', maxlength: 1000 })), extra),
    box(t('Payment'), h('label', { class: 'check' }, h('input', { type: 'radio', name: 'payment', value: 'cash', checked: true }), t('Pay when it arrives')),
    set.online && h('label', { class: 'check' }, h('input', { type: 'radio', name: 'payment', value: 'online' }), t('Pay online now')))),
  h('div', { class: 'sum' }, sum, send));
  if (!won && !(await api('GET', '/cart')).items.length) return cart();
  return () => { show(t('Checkout'), page); quote(); };
}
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
export const details = (o, actions) => h('div', { class: 'two' }, h('div', {}, box(t('Order'),
  h('p', {}, state(o.status), ', ', o.paid_at ? t('paid') : t('not paid'), o.tracking && `, ${o.courier} ${o.tracking}`),
  h('p', {}, o.address.name, ', ', o.address.phone, h('br'), parts.slice(2).map(([k]) => o.address[k]).filter(Boolean).join(', ')), o.note && h('p', {}, o.note), set.invoices && h('p', {}, h('a', { href: `${set.invoices}/${o.id}` }, t('Invoice (PDF)'))),
  Object.entries(o.data).map(([k, v]) => h('p', {}, t(k), ': ', String(v)))),
  box(t('History'), h('table', {}, h('tbody', {}, o.history.map(s => h('tr', {}, h('td', {}, date(s.created_at)), h('td', {}, t(s.status)), h('td', {}, s.note)))))), actions),
h('div', { class: 'sum' }, h('dl', {}, o.items.map(i => [h('dt', {}, `${i.quantity} × ${i.product_name} ${i.variant_name}`), h('dd', {}, money(i.price_cents * i.quantity))]), o.fees.map(f => [h('dt', {}, t(f.name)), h('dd', {}, money(f.cents))]), h('dt', { class: 'total' }, t('Total')), h('dd', { class: 'total' }, money(o.total_cents)))));
async function order(id) {
  const o = await api('GET', '/orders/' + encodeURIComponent(id)), open = o.status === 'pending' && !o.paid_at;
  return () => show(t('Order') + ' ' + o.id.slice(0, 8).toUpperCase(), details(o, open && h('div', { class: 'row' },
    o.payment === 'online' && h('button', { class: 'primary', type: 'button', onclick: run(() => pay(o)) }, t('Pay now')),
    h('button', { class: 'bad', type: 'button', onclick: run(async () => { if (confirm(t('Cancel this order?'))) { await api('POST', `/orders/${o.id}/cancel`); go(); } }) }, t('Cancel the order')))));
}

let visit = 0;
export async function go() {
  const mine = ++visit, [page, ...rest] = location.hash.replace(/^#\/?/, '').split('/').map(part => { try { return decodeURIComponent(part); } catch { return part; } });
  document.querySelector('#search input').value = page === 's' ? rest[0] : '';
  try {
    const paint = await ({ '': () => shelf({}), popular: () => shelf({ popular: true }), c: () => shelf({ category: rest[0] }), s: () => shelf({ q: rest[0] }), p: () => product(rest[0]), ...(set.store && { '': () => leave(home), popular: () => leave(home + 'popular'), c: () => leave(link('c', rest[0])), s: () => leave(home + 'search?q=' + encodeURIComponent(rest[0])), p: () => leave(link('p', rest[0])) }), cart, checkout: () => checkout(rest[0]), orders, o: () => order(rest[0]),
      admin: async () => (await import('./admin.js')).admin(rest) }[page] || (() => { throw new Error(t('Page not found')); }))();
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
api('GET', '/cart').then(c => { showCount(c.quantity); for (const el of document.querySelectorAll('[data-user]')) el.hidden = false; }, e => { const enter = document.getElementById('enter'); if (e instanceof SignIn && enter) enter.hidden = false; });
if (set.admin) mayManage().then(pages => { document.getElementById('manage').hidden = !pages.length; }, () => {});
