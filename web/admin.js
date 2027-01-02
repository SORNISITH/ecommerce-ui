import { blank, set, t, h, money, date, say, api, run, show, box, tip, picture, more, state, details, go, forgetCategories, mayManage, shopOf, shopLink } from './page.js';

let pages = [];
const tabs = now => !set.staff && h('nav', { class: 'tabs' }, [['', 'Orders'], ['sales', 'Sales'], ['products', 'Products'], ['checks', 'Product checks'], ['categories', 'Categories'], ['coupons', 'Coupons']].filter(([path]) => pages.includes(path || 'orders')).map(([path, name]) => h('a', { href: '#/admin/' + path, 'aria-current': path === now ? 'page' : null }, t(name))), pages.filter(page => page.url).map(page => h('a', { href: page.url }, t(page.name))));
const whole = set.currency === 'KHR', shown = cents => whole ? cents : (cents / 100).toFixed(2), cents = text => Math.round(Number(text) * (whole ? 1 : 100));
const table = (head, body) => h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, head.map(name => h('th', { class: ['Total', 'Price', 'Stock', 'Products'].includes(name) && !head.includes('SKU') ? 'num' : null }, name && t(name))))), body));

async function orders() {
  const body = h('tbody');
  let status = '';
  const load = cursor => api('GET', '/admin/orders?' + new URLSearchParams({ status, cursor }));
  const row = o => h('tr', {}, h('td', {}, h('a', { href: '#/admin/o/' + o.id }, o.id.slice(0, 8).toUpperCase())), h('td', {}, date(o.created_at)), h('td', {}, o.address.name), h('td', {}, state(o.status)), h('td', {}, o.paid_at ? t('paid') : t('not paid')), h('td', { class: 'num price' }, money(o.total_cents)));
  let pages = more(load, body, row);
  await pages.add();
  const list = h('div', {}, table(['Order', 'Date', 'Name', 'Status', 'Payment', 'Total'], body), pages.button);
  const states = [...new Set(Object.entries(set.flow || {}).flat(2))];
  return () => show(t('Orders'), tabs(''), h('label', { class: 'short' }, t('Status'), h('select', { onchange: run(async e => { status = e.target.value; body.replaceChildren(); const old = pages.button; pages = more(load, body, row); old.replaceWith(pages.button); await pages.add(); }) }, h('option', { value: '' }, t('All')), states.map(s => h('option', { value: s }, t(s))))), list);
}
async function order(id) {
  const o = await api('GET', '/admin/orders/' + encodeURIComponent(id)), next = (set.flow || {})[o.status] || [];
  const waits = o.payment === 'online' && !o.paid_at;
  const form = h('form', { onsubmit: run(async e => {
    const status = e.submitter.value;
    if (status === 'refund') await api('POST', `/admin/orders/${o.id}/refund`, { ref: form.elements.note.value });
    else if (status === 'paid') await api('POST', `/admin/orders/${o.id}/paid`, { ref: form.elements.note.value });
    else await api('POST', `/admin/orders/${o.id}/status`, { status, note: form.elements.note.value, courier: form.elements.courier.value, tracking: form.elements.tracking.value, restock: status === 'returned' && !!form.elements.restock?.checked });
    say(t('Saved')); go();
  }) }, box(t('Next step'), h('div', { class: 'pair' }, h('label', {}, t('Courier'), h('input', { name: 'courier', value: o.courier, list: 'couriers' }), h('datalist', { id: 'couriers' }, (set.couriers || []).map(c => h('option', { value: c.name })))), h('label', {}, t('Tracking number'), h('input', { name: 'tracking', value: o.tracking }))), h('label', {}, t('Note'), h('input', { name: 'note' })), next.includes('returned') && h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'restock' }), t('Returned: put the items back in stock')),
  h('div', { class: 'row' }, next.map(s => h('button', { value: s, class: s === 'cancelled' ? 'bad' : 'primary', disabled: waits && s !== 'cancelled' }, t(s))), !o.paid_at && h('button', { value: 'paid' }, t('Mark as paid')), o.paid_at && !o.refunded_at && ['cancelled', 'returned'].includes(o.status) && h('button', { value: 'refund' }, t('I gave the money back')))));
  return () => show(t('Order') + ' ' + o.id.slice(0, 8).toUpperCase(), tabs(''), !o.paid_at && o.pay_ref === 'claimed' && h('p', { class: 'panel in' }, t('The buyer says it is paid. Look in your bank app, then press "Mark as paid".')), set.people && !o.user_id.startsWith('guest:') && h('p', {}, h('a', { href: set.people + encodeURIComponent(o.user_id) + (o.status === 'delivered' ? '#reviews' : '') }, t(o.status === 'delivered' ? 'Rate this buyer' : 'Look at this buyer'))), details(o, form));
}
// checkText: what the staff said about a product, for its seller.
const checkText = p => ({ waiting: t('In the shop, the staff still looks at it'), rejected: t('Not in the shop. Change it, then the staff looks again.'), fixed: t('Not in the shop until the staff has looked again'), banned: t('Banned, it does not come back to the shop') })[p.check];
const checkNote = p => checkText(p) && [h('div', { class: p.check === 'waiting' ? 'muted' : 'bad' }, checkText(p)), p.reason && h('div', {}, h('b', {}, t('Reason') + ': '), p.reason)];
async function checks(status = 'open') {
  const names = { open: t('To check'), approved: t('approved'), rejected: t('rejected'), banned: t('banned') }, body = h('tbody');
  const pages = more(async cursor => {
    const page = await api('GET', '/admin/checks?' + new URLSearchParams({ status, cursor }));
    await Promise.all(page.items.map(async p => { p.shop = await shopOf(p.owner_id); }));
    return page;
  }, body, p => {
    const reason = h('input', { maxlength: 1000, placeholder: t('Reason, the seller reads it'), 'aria-label': t('Reason, the seller reads it') });
    const button = (to, name, kind) => p.check !== to && h('button', { type: 'button', class: kind, onclick: run(async () => {
      if (to !== 'approved' && !reason.value.trim()) { reason.focus(); throw new Error(t('Write a reason first.')); }
      if (to === 'banned' && !confirm(t('Ban this product? The seller cannot change it any more.'))) return;
      await api('PUT', '/admin/checks/' + p.id, { status: to, reason: reason.value }); say(t('Saved')); await go();
    }) }, name);
    return h('tr', { class: 'check-of' }, h('td', {}, h('div', { class: 'row' }, p.images.length ? p.images.map(url => h('a', { href: url, target: '_blank', rel: 'noopener' }, picture(url, p.name, 200))) : picture('', p.name))),
      h('td', {}, h('b', {}, set.store && ['waiting', 'approved'].includes(p.check) ? h('a', { href: set.store + 'p/' + encodeURIComponent(p.slug), target: '_blank' }, p.name) : p.name), h('div', { class: 'muted' }, [p.brand, date(p.created_at)].filter(Boolean).join(', ')), p.description && h('details', {}, h('summary', {}, t('Description')), h('p', { class: 'text' }, p.description)),
        p.check === 'fixed' && h('div', { class: 'bad' }, t('The seller changed it')), p.reason && h('div', {}, h('b', {}, t('Reason') + ': '), p.reason)),
      h('td', {}, shopLink(p.shop)), h('td', { class: 'num price' }, money(p.price_cents)), h('td', {}, reason, h('div', { class: 'row' }, button('approved', t('Approve'), 'primary'), button('rejected', t('Reject')), button('banned', t('Ban'), 'bad'))));
  });
  await pages.add();
  return () => show(t('Product checks'), tabs('checks'), h('label', { class: 'short' }, t('Status'), h('select', { onchange: e => { location.hash = '#/admin/checks/' + e.target.value; } }, Object.entries(names).map(([value, name]) => h('option', { value, selected: value === status }, name)))),
    body.children.length ? table(['Images', 'Product', 'Shop', 'Price', ''], body) : h('p', { class: 'muted' }, t('Nothing to check.')), pages.button);
}
async function products() {
  const body = h('tbody');
  const pages = more(cursor => api('GET', '/admin/products?cursor=' + cursor), body, p => h('tr', {}, h('td', {}, picture(p.images[0], p.name, 200)), h('td', {}, h('a', { href: '#/admin/p/' + p.id }, p.name), p.hidden && h('div', { class: 'muted' }, t('hidden')), checkNote(p)), h('td', { class: 'num' + (p.stock < 1 ? ' bad' : '') }, p.stock), h('td', { class: 'num price' }, money(p.price_cents))));
  await pages.add();
  return () => show(t('Products'), tabs('products'), h('a', { class: 'btn primary', href: '#/admin/p/new' }, t('New product')), set.excel && h('details', { class: 'panel' }, h('summary', { class: 'in' }, t('Change many products with Excel')), h('div', { class: 'in' }, h('p', {}, h('a', { class: 'btn', href: set.excel }, t('Download my products')), tip(t('Change the file and send it back. A row with a known SKU changes that product, a new SKU makes a new one. Write how many came in under "add stock". Nothing is deleted.'))),
    h('label', {}, t('Send the file (.xlsx or .csv)'), h('input', { type: 'file', accept: '.xlsx,.csv,.tsv', onchange: run(async e => {
      const file = e.target.files[0], body = new FormData(); body.append('file', file); e.target.value = '';
      // The server checks it too, so a browser that cannot do it only sends the file.
      const seen = set.excel_check && await import(set.excel_check).then(m => m.default.check({ name: file.name, currency: set.currency }, file)).catch(() => null);
      if (seen?.problems.length && !confirm(t('{n} rows in the file. Problems: {bad}', { n: seen.rows, bad: seen.problems.length }) + '\n\n' + seen.problems.slice(0, 10).join('\n') + '\n\n' + t('Send it anyway? Rows with a problem are not saved.'))) return;
      const answer = await fetch(set.excel, { method: 'POST', body, headers: { Accept: 'application/json' } }), out = await answer.json().catch(() => ({}));
      if (!answer.ok) throw new Error(out.error || t('Something went wrong, try again'));
      await go(); say(t('{n} products saved', { n: out.saved }) + (out.problems?.length ? '. ' + out.problems.slice(0, 5).join('. ') : ''), out.problems?.length > 0);
    }) })))), table(['', 'Name', 'Stock', 'Price'], body), pages.button);
}
async function product(id) {
  const fresh = id === 'new';
  const [p, categories] = await Promise.all([fresh ? { name: '', brand: '', description: '', images: [], data: {}, category_id: '', variants: [{ name: '', sku: '', stock: 0, price_cents: 0, was_cents: 0 }] } : api('GET', '/admin/products/' + encodeURIComponent(id)), api('GET', '/categories')]);
  const input = (name, value, more = {}) => h('input', { 'data-name': name, value: String(value), ...more });
  const rows = h('tbody', { class: 'opts' });
  let shots = p.images.map(url => ({ url }));
  const addRow = (v, shot = null) => {
    const stock = v.id ? h('div', { class: 'row' }, h('b', {}, v.stock), h('button', { type: 'button', onclick: run(async () => {
      const add = Number(prompt(t('How many come in? Use -3 to take 3 away.')));
      if (add) { await api('POST', `/admin/variants/${v.id}/stock`, { add }); v.stock += add; stock.firstChild.textContent = v.stock; }
    }) }, '±')) : input('stock', v.stock, { type: 'number', min: 0, required: true, 'aria-label': t('Stock') });
    const own = h('button', { type: 'button', class: 'own', 'aria-label': t('Picture of this option'), onclick: () => pick(row) });
    const row = h('tr', { 'data-id': v.id || '' }, h('td', {}, own), h('td', { 'data-label': t('Option') }, input('name', v.name, { 'aria-label': t('Option'), placeholder: t('Red, L'), maxlength: '200' })), h('td', { 'data-label': 'SKU' }, input('sku', v.sku, { 'aria-label': 'SKU' })),
      h('td', { 'data-label': t('Condition') }, h('select', { 'data-name': 'condition', 'aria-label': t('Condition') }, (set.conditions || ['new']).map(c => h('option', { value: c, selected: c === v.condition }, t(c))))),
      h('td', { 'data-label': t('Price') }, input('price', shown(v.price_cents), { type: 'number', min: 0, step: whole ? 1 : 0.01, required: true, 'aria-label': t('Price') })), h('td', { 'data-label': t('Old price') }, input('was', v.was_cents ? shown(v.was_cents) : '', { type: 'number', min: 0, step: whole ? 1 : 0.01, 'aria-label': t('Old price') })), h('td', { 'data-label': t('Stock') }, stock),
      h('td', {}, h('button', { type: 'button', 'aria-label': t('Remove'), onclick: () => { if (rows.children.length > 1) { row.remove(); paint(); } } }, '✕')));
    row.hiddenVariant = v.hidden; row.shot = shot;
    row.draw = () => { if (!shots.includes(row.shot)) row.shot = null; own.hidden = !shots.length && !set.files; own.replaceChildren(row.shot ? face(row.shot) : blank()); };
    rows.append(row);
  };
  // shots: the pictures in their order, the first one is the main picture; a file shows at once and uploads behind it.
  let queue = Promise.resolve(), lost = '', held = null;
  const face = s => s.local ? h('img', { class: 'pic', src: s.local, alt: '' }) : picture(s.url, '', 200);
  const grid = h('ul', { class: 'shots' }), links = h('div');
  const move = (s, to) => { shots.splice(shots.indexOf(s), 1); shots.splice(to, 0, s); paint(); };
  const paint = () => {
    grid.replaceChildren(...shots.map((s, i) => {
      const step = (by, text, label) => h('button', { type: 'button', 'data-by': String(by), 'aria-label': t(label), disabled: !shots[i + by], onclick: () => { move(s, i + by); grid.children[i + by].querySelector(`[data-by="${by}"]`).focus(); } }, text);
      return h('li', { draggable: true, 'aria-busy': String(!s.url), ondragstart: e => { held = s; e.dataTransfer.setData('text/plain', ''); }, ondragend: () => { held = null; },
        ondragover: e => { if (held) e.preventDefault(); }, ondrop: e => { if (held) { e.preventDefault(); move(held, i); } } },
      face(s), !i && h('b', {}, t('Main picture')), h('div', {}, step(-1, '‹', 'Move to the front'), step(1, '›', 'Move to the back'), set.files && h('button', { type: 'button', 'aria-label': t('Move and zoom'), title: t('Move and zoom'), disabled: !s.url || !s.local && !s.url.startsWith(set.files + '/'), onclick: run(() => adjust(s)) }, '✎'), h('button', { type: 'button', 'aria-label': t('Remove'), onclick: () => { shots.splice(i, 1); paint(); } }, '✕')));
    }));
    for (const row of rows.children) { row.draw(); row.querySelector('[data-name=name]').required = rows.children.length > 1; }
    each.hidden = shots.length < 2;
  };
  // adjust: moves and zooms a picture, always from the first one that was chosen.
  const adjust = async s => {
    const { crop } = await import(set.files + '/crop.js'), old = { local: s.local, url: s.url }, file = await crop(s.first ||= s.local || s.url, { whole: true });
    if (!file) return;
    s.local = URL.createObjectURL(file); s.url = ''; queue = queue.then(() => send(s, file, old)); paint();
  };
  const room = () => { if (shots.length >= 20) throw new Error(t('20 pictures at most')); };
  const send = async (s, file, old) => {
    try {
      const body = new FormData(); body.append('file', file);
      const answer = await fetch(set.files + '?public=1', { method: 'POST', body, headers: { Accept: 'application/json' } }), out = await answer.json().catch(() => ({}));
      if (!answer.ok) throw new Error(t(out.error || 'Something went wrong, try again'));
      s.url = out.url;
    } catch (error) { lost = file.name + ': ' + error.message; if (old) Object.assign(s, old); else shots = shots.filter(one => one !== s); say(lost, true); }
    paint();
  };
  // upload: a field for new pictures; added gets the first one.
  const upload = added => set.files && h('label', { class: 'drop' }, t('Drop pictures here, or press to choose'), h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: run(async e => {
    const files = [...e.target.files]; e.target.value = '';
    for (const [i, file] of files.entries()) { room(); const s = { local: URL.createObjectURL(file) }; shots.push(s); queue = queue.then(() => send(s, file)); if (!i) added?.(s); paint(); }
  }) }));
  const drop = upload();
  // addLink: a line for one link, its picture shows when the link is right.
  const take = async field => {
    const url = field.value.trim();
    if (!url) return;
    room();
    await new Promise((done, wrong) => Object.assign(new Image(), { onload: done, onerror: () => wrong(new Error(t('This link does not open a picture. Use the address of the picture, not of the page.'))), src: url }));
    if (!shots.some(s => s.url === url)) shots.push({ url });
    field.value = ''; paint(); field.focus();
  };
  const addLink = () => {
    const field = h('input', { inputmode: 'url', maxlength: '1000', placeholder: 'https://example.com/shirt.jpg', 'aria-label': t('Link of one picture'), onkeydown: e => { if (e.key === 'Enter') run(() => take(field))(e); } });
    const line = h('div', { class: 'link' }, field, h('button', { type: 'button', onclick: run(() => take(field)) }, t('Add')), h('button', { type: 'button', 'aria-label': t('Remove'), onclick: () => line.remove() }, '✕'));
    links.append(line); field.focus();
  };
  // pick: chooses the picture of one option.
  const pick = row => {
    const use = s => { row.shot = s; row.draw(); box.close(); };
    const box = h('dialog', { onclose: () => box.remove() }, h('h2', {}, t('Picture of this option')), h('div', { class: 'shots' }, shots.map((s, i) => h('button', { type: 'button', 'aria-label': t('Picture {n}', { n: i + 1 }), 'aria-pressed': String(s === row.shot), onclick: () => use(s) }, face(s)))), upload(use),
      h('div', { class: 'row end' }, row.shot && h('button', { type: 'button', onclick: () => use(null) }, t('No picture')), h('button', { type: 'button', onclick: () => box.close() }, t('Close'))));
    document.body.append(box); box.showModal();
  };
  const get = (row, name) => row.querySelector(`[data-name=${name}]`)?.value ?? '';
  // each: one option for every picture, with the price of the first option.
  const each = h('button', { type: 'button', onclick: () => {
    const first = rows.children[0], price = { price_cents: cents(get(first, 'price')), was_cents: cents(get(first, 'was')), condition: get(first, 'condition') };
    for (const s of shots) {
      if ([...rows.children].some(row => row.shot === s)) continue;
      const free = [...rows.children].find(row => !row.shot);
      if (free) free.shot = s; else addRow({ name: '', sku: '', stock: 0, ...price }, s);
    }
    paint();
    [...rows.querySelectorAll('[data-name=name]')].find(field => !field.value)?.focus();
    say(t('Now write the name of each option, for example Red'));
  } }, t('One option for each picture'));
  p.variants.forEach(v => addRow(v, shots.find(s => s.url === v.image)));
  paint();
  const form = h('form', { onsubmit: run(async () => {
    const f = form.elements;
    lost = '';
    for (const field of links.querySelectorAll('input')) await take(field);
    await queue;
    if (lost) throw new Error(lost);
    const saved = await api(fresh ? 'POST' : 'PUT', '/admin/products' + (fresh ? '' : '/' + p.id), { ...p, name: f.name.value, brand: f.brand.value, description: f.description.value, category_id: f.category.value, hidden: f.hide.checked, images: shots.map(s => s.url),
      variants: [...rows.children].map(row => ({ id: row.dataset.id, hidden: row.hiddenVariant, image: row.shot?.url || '', name: get(row, 'name'), sku: get(row, 'sku'), condition: get(row, 'condition'), price_cents: cents(get(row, 'price')), was_cents: cents(get(row, 'was')), stock: Number(get(row, 'stock')) })) });
    say(t('Saved'));
    if (fresh) location.hash = '#/admin/p/' + saved.id; else go();
  }) }, box(t('Product'), h('label', {}, t('Name'), h('input', { name: 'name', value: p.name, required: true, maxlength: 200 })),
  h('div', { class: 'pair' }, h('label', {}, t('Brand'), h('input', { name: 'brand', value: p.brand, maxlength: 200 })), h('label', {}, t('Category'), h('select', { name: 'category' }, h('option', { value: '' }, '–'), categories.map(c => h('option', { value: c.id, selected: c.id === p.category_id }, c.name))))),
  h('label', {}, t('Description'), h('textarea', { name: 'description' }, p.description)), h('b', {}, t('Pictures')), drop, grid, links, h('button', { type: 'button', onclick: addLink }, '+ ' + t('Add image link'))),
  box([t('Options'), tip(t('The same shirt in 5 colors is one product with 5 options. Give each color its own picture, buyers see it when they pick the color.'))], table(['', 'Option', 'SKU', 'Condition', 'Price', 'Old price', 'Stock', ''], rows), h('p', {}, h('button', { type: 'button', onclick: () => { addRow({ name: '', sku: '', stock: 0, price_cents: 0, was_cents: 0 }); paint(); } }, t('Add an option')), ' ', each)),
  h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'hide', checked: !!p.hidden }), t('Hide it in the shop')),
  h('div', { class: 'row end' }, h('button', { class: 'primary' }, t('Save')), !fresh && h('button', { class: 'bad', type: 'button', onclick: run(async () => { if (confirm(t('Delete this product?'))) { await api('DELETE', '/admin/products/' + p.id); location.hash = '#/admin/products'; } }) }, t('Delete'))));
  return () => show(fresh ? t('New product') : p.name, tabs('products'), checkText(p) && h('div', { class: 'panel in' }, checkNote(p)), form);
}
async function categories() {
  const all = await api('GET', '/categories'), names = Object.fromEntries(all.map(c => [c.id, c.name]));
  const done = () => { forgetCategories(); go(); };
  const form = h('form', { class: 'panel in', onsubmit: run(async () => { await api('POST', '/admin/categories', { name: form.elements.name.value, parent_id: form.elements.parent.value }); done(); }) },
    h('div', { class: 'pair' }, h('label', {}, t('Name'), h('input', { name: 'name', required: true, maxlength: 200 })), h('label', {}, t('Inside'), h('select', { name: 'parent' }, h('option', { value: '' }, '–'), all.map(c => h('option', { value: c.id }, c.name))))), h('button', { class: 'primary' }, t('Add a category')));
  return () => show(t('Categories'), tabs('categories'), form, table(['Name', 'Inside', 'Products', ''], h('tbody', {}, all.map(c => h('tr', {}, h('td', {}, c.name), h('td', {}, names[c.parent_id] || ''), h('td', { class: 'num' }, c.products),
    h('td', { class: 'num' }, h('button', { class: 'bad', type: 'button', onclick: run(async () => { if (confirm(t('Delete this category? Its products stay.'))) { await api('DELETE', '/admin/categories/' + c.id); done(); } }) }, t('Delete'))))))));
}
async function sales(days = '30') {
  const [all, low] = await Promise.all([api('GET', '/admin/sales?days=' + encodeURIComponent(days)), api('GET', '/admin/stock?most=5').catch(() => [])]);
  const top = Math.max(1, ...all.days.map(d => d.cents)), day = d => new Date(d.day + 'T00:00').toLocaleDateString(set.lang, { dateStyle: 'medium' });
  const said = d => `${day(d)}: ${money(d.cents)}, ${d.orders} ${t('Orders').toLowerCase()}`;
  const tip = h('p', { class: 'muted', role: 'status' }, t('Point at a bar to see the day.'));
  const chart = h('div', { class: 'bars', role: 'img', 'aria-label': t('Income per day') + ': ' + money(all.cents), onmouseleave: () => { tip.textContent = t('Point at a bar to see the day.'); } },
    all.days.map(d => { const bar = h('span', { onmouseenter: () => { tip.textContent = said(d); }, onclick: () => { tip.textContent = said(d); } }, h('i')); bar.firstChild.style.height = d.cents / top * 100 + '%'; return bar; }));
  return () => show(t('Sales'), tabs('sales'), h('label', { class: 'short' }, t('Time'), h('select', { onchange: e => { location.hash = '#/admin/sales/' + e.target.value; } }, ['7', '30', '90', '365'].map(n => h('option', { value: n, selected: n === days }, t('{n} days', { n }))))),
    box(t('Income per day'), h('p', { class: 'price big' }, money(all.cents)), h('p', { class: 'muted' }, all.orders + ' ' + t('Orders').toLowerCase()), chart, h('div', { class: 'ends' }, h('span', {}, day(all.days[0])), h('span', {}, day(all.days.at(-1)))), tip,
      h('details', {}, h('summary', {}, t('Show the numbers')), table(['Date', 'Orders', 'Total'], h('tbody', {}, all.days.filter(d => d.orders).reverse().map(d => h('tr', {}, h('td', {}, day(d)), h('td', {}, d.orders), h('td', { class: 'num price' }, money(d.cents)))))))),
    h('div', { class: 'halves' }, box(t('Best products'), all.best.length ? table(['Name', 'Quantity', 'Total'], h('tbody', {}, all.best.map(p => h('tr', {}, h('td', {}, p.name), h('td', {}, p.quantity), h('td', { class: 'num price' }, money(p.cents)))))) : h('p', { class: 'muted' }, t('No orders yet.'))),
      box(t('Buy again soon'), low.length ? table(['Name', 'Stock'], h('tbody', {}, low.map(v => h('tr', {}, h('td', {}, h('a', { href: '#/admin/p/' + v.product_id }, `${v.product} ${v.variant}`)), h('td', { class: 'num' + (v.stock < 1 ? ' bad' : '') }, v.stock))))) : h('p', { class: 'muted' }, t('Everything has more than 5 left.')))));
}
async function coupons() {
  const at = '/' + set.coupons, all = await api('GET', at), num = name => Number(form.elements[name].value) || 0;
  const time = (name, end) => form.elements[name].value ? new Date(form.elements[name].value + (end ? 'T23:59:59.999' : 'T00:00')).getTime() : 0;
  const input = (name, label, more) => h('label', {}, t(label), h('input', { name, ...more }));
  const number = { type: 'number', min: 0 };
  const form = h('form', { class: 'panel in', onsubmit: run(async () => {
    const percent = form.elements.kind.value === 'percent';
    await api('POST', at, { code: form.elements.code.value, percent: percent ? num('value') : 0, cents: percent ? 0 : cents(num('value')), min_cents: cents(num('least')), most: num('most'), per_user: num('per_user'), starts_at: time('starts'), ends_at: time('ends', true) });
    say(t('Saved')); go();
  }) }, h('div', { class: 'pair' }, input('code', 'Code', { required: true, maxlength: 40, placeholder: 'NEW10' }), h('label', {}, t('Kind'), h('select', { name: 'kind' }, h('option', { value: 'percent' }, t('Percent')), h('option', { value: 'cents' }, set.currency))), input('value', 'Discount', { ...number, step: 'any', required: true }), input('least', 'Cart from', { ...number, step: 'any' }),
    input('most', 'Uses, empty = no limit', number), input('per_user', 'Uses of one person', number), input('starts', 'First day', { type: 'date' }), input('ends', 'Last day', { type: 'date' })), h('button', { class: 'primary' }, t('Save the coupon')));
  const until = c => c.ends_at ? new Date(c.ends_at).toLocaleDateString(set.lang, { dateStyle: 'medium' }) : '';
  return () => show(t('Coupons'), tabs('coupons'), form, table(['Code', 'Discount', 'Cart from', 'Used', 'Last day', ''], h('tbody', {}, all.map(c => h('tr', {}, h('td', {}, h('b', {}, c.code)), h('td', {}, c.percent ? c.percent + ' %' : money(c.cents)), h('td', {}, c.min_cents ? money(c.min_cents) : ''), h('td', {}, c.used + (c.most ? ' / ' + c.most : '')), h('td', { class: c.ends_at && c.ends_at < Date.now() ? 'bad' : '' }, until(c)),
    h('td', { class: 'num' }, h('button', { class: 'bad', type: 'button', onclick: run(async () => { if (confirm(t('Delete this coupon?'))) { await api('DELETE', at + '/' + encodeURIComponent(c.code)); go(); } }) }, t('Delete'))))))));
}
export const admin = async ([page = '', id]) => {
  pages = await mayManage();
  if (!set.staff && pages[0]?.url) { location.replace(pages[0].url); return () => {}; } // the staff has its own pages
  if (!page && !pages.includes('orders')) page = pages[0] || '';
  return ({ '': orders, o: () => order(id), products, checks: () => checks(id), p: () => product(id), categories, sales: () => sales(id), coupons }[page] || orders)();
};
