// shows "Sign in" or the account and the cart of the last page before the first paint
try {
  const all = localStorage.nzCart, guest = !all || all[0] === 'g', n = guest ? (all || '').slice(1) : all, count = document.getElementById('count');
  for (const e of document.querySelectorAll(guest ? '#enter' : '[data-user]')) e.hidden = false;
  if (n > 0) { count.textContent = n; count.hidden = false; }
  const open = all ? (localStorage.nzOrders || '0').split(' ')[0] : 0;
  if (open > 0) { document.getElementById('open').textContent = open; document.getElementById('orders').hidden = false; }
  const news = localStorage.nzNews;
  for (const e of document.querySelectorAll('[data-news]')) if (news > 0) { e.textContent = news > 49 ? '50+' : news; e.hidden = false; }
} catch { /* no storage */ }
