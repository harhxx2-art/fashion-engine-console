import { el, icon, money, fmtDate, timeAgo, statusChip, skeletonCards, banner, emptyState } from '../util.js?v=4';
import * as sb from '../sb.js?v=4';
import { state, route, navigate, setTopbar, setView, currency, lowStockThreshold } from '../app.js?v=4';

function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function dayKey(d) { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }

function statCard(cls, iconName, value, label, sub) {
  return el('div', { class: `stat ${cls}` },
    el('div', { class: 'row between' }, el('div', { class: 'stat-ico' }, icon(iconName)), el('div', { class: 'val' }, value)),
    el('div', { class: 'lbl' }, label), sub ? el('div', { class: 'sub' }, sub) : null);
}

route(/^\/$/, async () => {
  const store = state.store;
  if (!store) { return el('div', { class: 'col gap-14' }, banner('info', 'أنت في وضع مدير المنظومة. أنشئ متجراً أو اختر متجراً لإدارة منتجاته.'), el('button', { class: 'btn', onclick: () => navigate('/platform') }, icon('sparkles'), 'إدارة المنظومة والمتاجر')); }
  setTopbar(store.app_name || store.name, 'نظرة عامة على المتجر');
  setView(el('div', { class: 'col gap-14' }, skeletonCards(2, 96), skeletonCards(1, 160)));

  const [ordersRes, productsRes, customersRes] = await Promise.all([
    sb.from('orders').select('id,order_number,status,total,created_at,customer_name,payment_method,order_items(id,quantity)').eq('store_id', store.id).order('created_at', { ascending: false }).limit(200),
    sb.from('products').select('id,name,is_active,price,product_variants(stock,color_name,size,is_active),product_images(url)').eq('store_id', store.id),
    sb.from('customers').select('id', { count: 'exact', head: true }).eq('store_id', store.id),
  ]);
  const orders = Array.isArray(ordersRes) ? ordersRes : [];
  const products = Array.isArray(productsRes) ? productsRes : [];
  const customersCount = Array.isArray(customersRes) ? customersRes.length : 0;
  const threshold = lowStockThreshold();
  const cur = currency();

  const active = orders.filter(o => o.status !== 'CANCELLED');
  const sales = active.reduce((s, o) => s + Number(o.total || 0), 0);
  const newCount = orders.filter(o => o.status === 'NEW').length;
  const doneCount = orders.filter(o => o.status === 'DELIVERED').length;
  const todayOrders = orders.filter(o => dayKey(o.created_at) === dayKey(new Date())).length;

  // low stock
  const lowVariants = [];
  let totalUnits = 0;
  for (const p of products) {
    for (const v of (p.product_variants || [])) {
      if (v.is_active === false) continue;
      totalUnits += Number(v.stock || 0);
      if (Number(v.stock || 0) <= threshold) lowVariants.push({ product: p, variant: v });
    }
  }
  const activeProducts = products.filter(p => p.is_active).length;

  // 7-day chart
  const days = [];
  for (let i = 6; i >= 0; i--) { const d = startOfDay(new Date()); d.setDate(d.getDate() - i); days.push({ key: dayKey(d), date: d, total: 0 }); }
  const byKey = Object.fromEntries(days.map(d => [d.key, d]));
  active.forEach(o => { const k = dayKey(o.created_at); if (byKey[k]) byKey[k].total += Number(o.total || 0); });
  const maxDay = Math.max(1, ...days.map(d => d.total));
  const weekTotal = days.reduce((s, d) => s + d.total, 0);
  const dayNames = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

  const chart = el('div', { class: 'chart' }, ...days.map(d => el('div', { class: 'bar-wrap' },
    el('div', { class: `bar ${d.total <= 0 ? 'zero' : ''}`, style: { height: Math.max(4, Math.round(d.total / maxDay * 100)) + '%' }, title: `${fmtDate(d.date.toISOString(), false)}: ${money(d.total, cur)}` },
      d.total > 0 ? el('span', { class: 'tip' }, Math.round(d.total)) : null),
    el('span', { class: 'bar-lbl' }, dayNames[d.date.getDay()]))));

  const recent = orders.slice(0, 5);
  const node = el('div', { class: 'col gap-14 fade-in' },
    // hero
    el('div', { class: 'card', style: { background: 'linear-gradient(135deg, var(--primary), color-mix(in srgb, var(--primary) 82%, var(--gold)))', color: 'var(--on-primary)', border: 'none' } },
      el('div', { class: 'row between wrap' },
        el('div', { class: 'col gap-4' },
          el('div', { class: 'small', style: { opacity: .75 } }, 'مبيعات المتجر بدون الطلبات الملغاة'),
          el('div', { style: { fontSize: '27px', fontWeight: '800' } }, money(sales, cur)),
          el('div', { class: 'small', style: { opacity: .8 } }, `${active.length} طلب · ${todayOrders} طلب اليوم · ${totalUnits} قطعة في المخزون`)),
        el('div', { class: 'row gap-6' },
          el('button', { class: 'btn sm', style: { background: 'var(--gold)', color: '#1c1508' }, onclick: () => navigate('/products/new') }, icon('plus'), 'منتج جديد'),
          el('button', { class: 'btn sm ghost', style: { color: 'var(--on-primary)', borderColor: 'color-mix(in srgb, var(--on-primary) 30%, transparent)' }, onclick: () => navigate('/orders') }, 'الطلبات')))),
    // stats
    el('div', { class: 'stats' },
      statCard('blue', 'orders', String(newCount), 'طلبات جديدة', 'بانتظار التأكيد'),
      statCard('green', 'check', String(doneCount), 'طلبات مكتملة', 'تم تسليمها للعميل'),
      statCard('gold', 'box', String(activeProducts), 'المنتجات المنشورة', `من إجمالي ${products.length} منتج`),
      statCard(lowVariants.length ? 'red' : 'green', 'alert', String(lowVariants.length), 'خيارات منخفضة المخزون', `الكمية ≤ ${threshold}`)),
    // chart
    el('div', { class: 'card' },
      el('div', { class: 'row between mb-8' }, el('div', {}, el('h2', {}, 'إحصائيات المبيعات'), el('div', { class: 'small muted' }, 'آخر 7 أيام')), el('div', { class: 'bold' }, money(weekTotal, cur))),
      chart),
    // recent orders
    el('div', {},
      el('div', { class: 'section-title' }, el('h2', {}, 'أحدث الطلبات'), el('button', { class: 'btn xs ghost', onclick: () => navigate('/orders') }, 'عرض الكل')),
      el('div', { class: 'card pad-0' }, recent.length ? recent.map(o => orderRow(o, cur)) : emptyState('orders', 'لا توجد طلبات بعد', 'عندما ينشئ عملاء طلبات من تطبيق المتجر ستظهر هنا.'))),
    // low stock list
    lowVariants.length ? el('div', {},
      el('div', { class: 'section-title' }, el('h2', {}, 'تنبيهات المخزون'), el('button', { class: 'btn xs ghost', onclick: () => navigate('/stock') }, 'إدارة المخزون')),
      el('div', { class: 'card pad-0' }, ...lowVariants.slice(0, 6).map(({ product, variant }) => {
        const img = product.product_images?.[0]?.url;
        return el('button', { class: 'order-row', style: { width: '100%', background: 'none', border: 'none', borderBottom: '1px solid var(--border)', textAlign: 'right' }, onclick: () => navigate('/products/' + product.id) },
          el('div', { class: 'item-line', style: { padding: 0, border: 'none', flex: 1 } },
            el('div', { class: 'im' }, img ? el('img', { src: img, alt: '' }) : icon('image')),
            el('div', { class: 'grow' }, el('div', { class: 'nm ellipsis' }, product.name), el('div', { class: 'meta' }, `${variant.color_name} · مقاس ${variant.size}`))),
          el('span', { class: `chip ${Number(variant.stock) === 0 ? 'red' : 'amber'}` }, Number(variant.stock) === 0 ? 'نفد المخزون' : `متبقي ${variant.stock}`));
      }))) : null,
    el('div', { class: 'tiny muted center mt-8' }, 'آخر تحديث: ' + fmtDate(new Date().toISOString())));
  return node;
});

function orderRow(o, cur) {
  return el('button', { class: 'order-row', style: { width: '100%', background: 'none', border: 'none', borderBottom: '1px solid var(--border)', textAlign: 'right' }, onclick: () => navigate('/orders/' + o.id) },
    el('div', { class: 'grow' },
      el('div', { class: 'o-num' }, o.order_number),
      el('div', { class: 'o-meta' }, `${o.customer_name} · ${timeAgo(o.created_at)}`)),
    el('div', { style: { textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '5px' } },
      el('div', { class: 'o-total' }, money(o.total, cur)),
      statusChip(o.status)));
}
