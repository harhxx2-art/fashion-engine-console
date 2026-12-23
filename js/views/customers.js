import { el, icon, money, fmtDate, timeAgo, statusChip, banner, emptyState, skeletonCards, clear, initials } from '../util.js?v=6';
import * as sb from '../sb.js?v=6';
import { state, route, navigate, setTopbar, setView, currency } from '../app.js?v=6';

route(/^\/customers$/, async () => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً.');
  setTopbar('العملاء', 'العملاء المسجلون وسجل مشترياتهم');
  const wrap = el('div', { class: 'col gap-14 fade-in' });
  const search = el('input', { class: 'input', placeholder: 'ابحث بالاسم أو رقم الهاتف…', type: 'search' });
  const summary = el('div', { class: 'stats' });
  const list = el('div');
  wrap.append(el('div', { class: 'searchbar' }, icon('search'), search), summary, list);
  setView(wrap);
  let customers = [], orders = [];
  const cur = currency();

  const statsFor = (c) => {
    const os = orders.filter(o => o.customer_id === c.id);
    const active = os.filter(o => o.status !== 'CANCELLED');
    return { count: os.length, spent: active.reduce((s, o) => s + Number(o.total || 0), 0) };
  };
  const render = () => {
    const q = search.value.trim().toLowerCase();
    const rows = customers.filter(c => !q || `${c.name} ${c.phone} ${c.email}`.toLowerCase().includes(q));
    clear(summary);
    const totalSpent = orders.filter(o => o.status !== 'CANCELLED').reduce((s, o) => s + Number(o.total || 0), 0);
    const card = (cls, ic, val, lbl) => el('div', { class: `stat ${cls}` }, el('div', { class: 'row between' }, el('div', { class: 'stat-ico' }, icon(ic)), el('div', { class: 'val' }, val)), el('div', { class: 'lbl' }, lbl));
    summary.append(card('gold', 'users', String(customers.length), 'إجمالي العملاء'), card('green', 'wallet', money(totalSpent, cur), 'إجمالي مشتريات العملاء'), card('blue', 'orders', String(orders.length), 'طلبات العملاء'));
    clear(list);
    if (!rows.length) {
      list.appendChild(el('div', { class: 'card' }, emptyState('users', customers.length ? 'لا توجد نتائج' : 'لا يوجد عملاء بعد', 'يُضاف العميل تلقائياً عند إتمام أول طلب من تطبيق المتجر.')));
      return;
    }
    const box = el('div', { class: 'card pad-0' });
    rows.forEach(c => {
      const st = statsFor(c);
      box.appendChild(el('button', { class: 'order-row', style: { width: '100%', background: 'none', border: 'none', borderBottom: '1px solid var(--border)', textAlign: 'right' }, onclick: () => navigate('/customers/' + c.id) },
        el('div', { class: 'avatar' }, initials(c.name)),
        el('div', { class: 'grow' },
          el('div', { class: 'bold ellipsis' }, c.name || 'عميل بدون اسم'),
          el('div', { class: 'o-meta ltr', style: { textAlign: 'right' } }, c.phone)),
        el('div', { style: { textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' } },
          el('div', { class: 'bold small' }, money(st.spent, cur)),
          el('div', { class: 'tiny muted' }, `${st.count} طلب`))));
    });
    list.appendChild(box);
  };
  search.addEventListener('input', render);
  clear(list).appendChild(skeletonCards(3, 66));
  try {
    const [cRes, oRes] = await Promise.all([
      sb.from('customers').select('id,name,phone,email,created_at').eq('store_id', store.id).order('created_at', { ascending: false }).limit(500),
      sb.from('orders').select('id,customer_id,total,status').eq('store_id', store.id).limit(1000),
    ]);
    customers = Array.isArray(cRes) ? cRes : []; orders = Array.isArray(oRes) ? oRes : [];
    render();
  } catch (e) { clear(list).appendChild(el('div', { class: 'card' }, banner('error', e.message))); }
  return wrap;
});

route(/^\/customers\/([^/]+)$/, async ({ params }) => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً.');
  const id = params[0];
  setTopbar('ملف العميل', 'بيانات الاتصال وسجل الطلبات', { back: () => navigate('/customers') });
  setView(skeletonCards(2, 140));
  const cur = currency();
  let c, orders = [], addresses = [];
  try {
    const rows = await sb.from('customers').select('*').eq('id', id).eq('store_id', store.id).limit(1);
    c = Array.isArray(rows) ? rows[0] : null;
    if (c) {
      const [oRes, aRes] = await Promise.all([
        sb.from('orders').select('id,order_number,status,total,created_at,order_items(id,quantity)').eq('store_id', store.id).eq('customer_id', c.id).order('created_at', { ascending: false }).limit(100),
        sb.from('customer_addresses').select('*').eq('store_id', store.id).eq('customer_id', c.id).order('created_at', { ascending: false }),
      ]);
      orders = Array.isArray(oRes) ? oRes : []; addresses = Array.isArray(aRes) ? aRes : [];
    }
  } catch (e) { return el('div', { class: 'card' }, banner('error', e.message)); }
  if (!c) return el('div', { class: 'card' }, emptyState('users', 'العميل غير موجود', '', el('button', { class: 'btn', onclick: () => navigate('/customers') }, 'العودة للعملاء')));
  const active = orders.filter(o => o.status !== 'CANCELLED');
  const spent = active.reduce((s, o) => s + Number(o.total || 0), 0);
  return el('div', { class: 'col gap-14 fade-in' },
    el('div', { class: 'card col gap-10' },
      el('div', { class: 'row' },
        el('div', { class: 'avatar', style: { width: '48px', height: '48px', fontSize: '18px' } }, initials(c.name)),
        el('div', { class: 'grow' }, el('div', { class: 'bold', style: { fontSize: '17px' } }, c.name || 'عميل بدون اسم'), el('div', { class: 'small muted' }, c.email || 'بدون بريد إلكتروني'), el('div', { class: 'small muted' }, 'عميل منذ ' + fmtDate(c.created_at, false)))),
      el('div', { class: 'row between' },
        el('div', { class: 'bold ltr' }, c.phone || '—'),
        el('div', { class: 'row gap-6' },
          c.phone ? el('a', { class: 'btn sm ghost', href: 'tel:' + c.phone }, icon('phone'), 'اتصال') : null,
          c.phone ? el('a', { class: 'btn sm ghost', href: `https://wa.me/2${String(c.phone).replace(/^0/, '')}`, target: '_blank', rel: 'noopener' }, icon('whats'), 'واتساب') : null))),
    el('div', { class: 'stats' },
      el('div', { class: 'stat gold' }, el('div', { class: 'row between' }, el('div', { class: 'stat-ico' }, icon('wallet')), el('div', { class: 'val' }, money(spent, cur))), el('div', { class: 'lbl' }, 'إجمالي المشتريات')),
      el('div', { class: 'stat blue' }, el('div', { class: 'row between' }, el('div', { class: 'stat-ico' }, icon('orders')), el('div', { class: 'val' }, String(orders.length))), el('div', { class: 'lbl' }, 'عدد الطلبات')),
      el('div', { class: 'stat green' }, el('div', { class: 'row between' }, el('div', { class: 'stat-ico' }, icon('check')), el('div', { class: 'val' }, String(orders.filter(o => o.status === 'DELIVERED').length))), el('div', { class: 'lbl' }, 'طلبات مستلمة'))),
    addresses.length ? el('div', { class: 'card col gap-10' },
      el('h2', {}, 'العناوين المحفوظة'),
      ...addresses.map(a => el('div', { class: 'col gap-4', style: { paddingBottom: '8px', borderBottom: '1px solid var(--border)' } },
        el('div', { class: 'row gap-6' }, el('span', { class: 'chip outline' }, a.label || 'العنوان'), a.is_default ? el('span', { class: 'chip gold' }, 'افتراضي') : null, el('span', { class: 'small bold' }, a.recipient || '')),
        el('div', { class: 'small muted' }, `${a.governorate || ''} · ${a.area || ''} · ${a.address || ''}`),
        el('div', { class: 'tiny muted ltr', style: { textAlign: 'right' } }, a.phone)))) : null,
    el('div', {},
      el('div', { class: 'section-title' }, el('h2', {}, 'سجل الطلبات')),
      el('div', { class: 'card pad-0' }, orders.length ? orders.map(o => {
        const qty = (o.order_items || []).reduce((s, i) => s + Number(i.quantity || 0), 0);
        return el('button', { class: 'order-row', style: { width: '100%', background: 'none', border: 'none', borderBottom: '1px solid var(--border)', textAlign: 'right' }, onclick: () => navigate('/orders/' + o.id) },
          el('div', { class: 'grow' }, el('div', { class: 'o-num ltr' }, o.order_number), el('div', { class: 'o-meta' }, `${timeAgo(o.created_at)} · ${qty} قطعة`)),
          el('div', { style: { textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' } }, el('div', { class: 'o-total' }, money(o.total, cur)), statusChip(o.status)));
      }) : emptyState('orders', 'لا توجد طلبات لهذا العميل', ''))));
});
