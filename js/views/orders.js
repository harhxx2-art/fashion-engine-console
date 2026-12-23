import { el, icon, money, fmtDate, timeAgo, statusChip, toast, banner, openModal, confirmDialog, emptyState, skeletonCards, paymentLabel, clear, STATUS, STATUS_FLOW } from '../util.js?v=5';
import * as sb from '../sb.js?v=5';
import { state, route, navigate, setTopbar, setView, currency } from '../app.js?v=5';

const NEXT_STEP = {
  NEW: { to: 'CONFIRMING', label: 'قبول الطلب وتأكيده', icon: 'check' },
  CONFIRMING: { to: 'PREPARING', label: 'بدء تجهيز الطلب', icon: 'box' },
  PREPARING: { to: 'OUT_FOR_DELIVERY', label: 'خرج للتوصيل', icon: 'truck' },
  OUT_FOR_DELIVERY: { to: 'DELIVERED', label: 'تم التسليم', icon: 'check' },
};

export async function setOrderStatus(order, status) {
  if (!state.store) throw new Error('لا يوجد متجر');
  const rows = await sb.from('orders').update({ status }).eq('id', order.id).eq('store_id', state.store.id).select('id,status,order_number');
  if (!Array.isArray(rows) || !rows.length) throw new Error('تعذر تحديث حالة الطلب — تحقق من صلاحياتك');
  return rows[0];
}

// ============================================================ LIST
route(/^\/orders$/, async () => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً.');
  setTopbar('الطلبات', 'متابعة الطلبات وتحديث حالتها', { actions: [el('button', { class: 'btn sm ghost', onclick: () => load(true) }, icon('refresh'))] });

  const wrap = el('div', { class: 'col gap-14 fade-in' });
  const tabs = el('div', { class: 'ordertabs' });
  const search = el('input', { class: 'input', placeholder: 'ابحث برقم الطلب أو اسم/هاتف العميل…', type: 'search' });
  const dateSel = el('select', { class: 'input', style: { maxWidth: '170px' } },
    el('option', { value: 'all' }, 'كل التواريخ'), el('option', { value: 'today' }, 'اليوم'), el('option', { value: '7' }, 'آخر 7 أيام'), el('option', { value: '30' }, 'آخر 30 يوماً'));
  const list = el('div');
  wrap.append(tabs, el('div', { class: 'row', style: { gap: '8px' } }, el('div', { class: 'searchbar grow' }, icon('search'), search), dateSel), list);
  setView(wrap);
  let orders = [];
  let filter = 'ALL';
  const cur = currency();

  const render = () => {
    const now = Date.now();
    const q = search.value.trim().toLowerCase();
    const counts = { ALL: orders.length };
    orders.forEach(o => counts[o.status] = (counts[o.status] || 0) + 1);
    clear(tabs);
    [['ALL', 'الكل'], ...STATUS_FLOW.map(s => [s, STATUS[s].label]), ['CANCELLED', 'ملغي']].forEach(([k, label]) => tabs.appendChild(el('button', { class: `chip ${filter === k ? 'active' : ''}`, onclick: () => { filter = k; render(); } }, `${label} (${counts[k] || 0})`)));
    let rows = orders.filter(o => {
      if (filter !== 'ALL' && o.status !== filter) return false;
      if (q && !(`${o.order_number} ${o.customer_name} ${o.phone}`.toLowerCase().includes(q))) return false;
      const t = new Date(o.created_at).getTime();
      if (dateSel.value === 'today') return t >= new Date().setHours(0, 0, 0, 0);
      if (dateSel.value === '7') return now - t <= 7 * 86400000;
      if (dateSel.value === '30') return now - t <= 30 * 86400000;
      return true;
    });
    clear(list);
    if (!rows.length) {
      list.appendChild(el('div', { class: 'card' }, orders.length
        ? emptyState('search', 'لا توجد طلبات مطابقة', 'جرّب تغيير الفلتر أو كلمة البحث.')
        : emptyState('orders', 'لا توجد طلبات بعد', 'عندما يطلب العملاء من التطبيق ستظهر الطلبات هنا مع إشعار فوري.')));
      return;
    }
    const box = el('div', { class: 'card pad-0' });
    rows.forEach(o => {
      const items = Array.isArray(o.order_items) ? o.order_items : [];
      const qty = items.reduce((s, i) => s + Number(i.quantity || 0), 0);
      box.appendChild(el('button', { class: 'order-row', style: { width: '100%', background: 'none', border: 'none', borderBottom: '1px solid var(--border)', textAlign: 'right' }, onclick: () => navigate('/orders/' + o.id) },
        el('div', { class: 'avatar', style: { background: 'var(--surface-3)', color: 'var(--text-2)' } }, o.customer_name ? o.customer_name.trim()[0] : '؟'),
        el('div', { class: 'grow' },
          el('div', { class: 'row gap-6' }, el('span', { class: 'o-num ltr' }, o.order_number), qty ? el('span', { class: 'chip outline' }, `${qty} قطعة`) : null),
          el('div', { class: 'o-meta' }, `${o.customer_name} · ${o.governorate || ''} · ${timeAgo(o.created_at)}`)),
        el('div', { style: { textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '5px' } },
          el('div', { class: 'o-total' }, money(o.total, cur)),
          statusChip(o.status))));
    });
    list.appendChild(box);
    list.appendChild(el('div', { class: 'tiny muted center mt-12' }, `عرض ${rows.length} من ${orders.length} طلب · يتم التحديث تلقائياً عند وصول طلب جديد`));
  };

  const load = async (showToast = false) => {
    try {
      const res = await sb.from('orders').select('id,order_number,customer_name,phone,governorate,status,total,payment_method,created_at,order_items(id,quantity)').eq('store_id', store.id).order('created_at', { ascending: false }).limit(250);
      orders = Array.isArray(res) ? res : [];
      render();
      if (showToast) toast('تم تحديث قائمة الطلبات', 'ok');
    } catch (e) {
      clear(list).appendChild(el('div', { class: 'card' }, banner('error', e.message)));
    }
  };
  search.addEventListener('input', render);
  dateSel.addEventListener('change', render);
  const onChanged = () => load(false);
  window.addEventListener('fe:orders-changed', onChanged);
  clear(list).appendChild(skeletonCards(3, 74));
  await load();
  return wrap;
});

// ============================================================ DETAIL
route(/^\/orders\/([^/]+)$/, async ({ params }) => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً.');
  const id = params[0];
  setTopbar('تفاصيل الطلب', 'متابعة الطلب وتحديث حالته', { back: () => navigate('/orders') });
  setView(skeletonCards(3, 130));
  let order, items = [];
  try {
    const rows = await sb.from('orders').select('*').eq('id', id).eq('store_id', store.id).limit(1);
    order = Array.isArray(rows) ? rows[0] : null;
    if (order) {
      const it = await sb.from('order_items').select('*').eq('order_id', id).eq('store_id', store.id).order('created_at', { ascending: true });
      items = Array.isArray(it) ? it : [];
    }
  } catch (e) { return el('div', { class: 'card' }, banner('error', e.message)); }
  if (!order) return el('div', { class: 'card' }, emptyState('orders', 'الطلب غير موجود', 'قد يكون الطلب تابعاً لمتجر آخر أو تم حذفه.', el('button', { class: 'btn', onclick: () => navigate('/orders') }, 'العودة للطلبات')));
  return renderOrderDetail(order, items);
});

export function renderOrderDetail(order, items) {
  const cur = currency();
  const wrap = el('div', { class: 'col gap-14 fade-in' });
  const actionBox = el('div', { class: 'col gap-10' });

  const doUpdate = async (status, successMsg) => {
    try {
      await setOrderStatus(order, status);
      toast(successMsg || 'تم تحديث حالة الطلب', 'ok');
      // reload detail
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      window.dispatchEvent(new CustomEvent('fe:orders-changed'));
    } catch (e) { toast(e.message || 'تعذر تحديث الحالة', 'err'); }
  };

  // status timeline
  const isCancelled = order.status === 'CANCELLED';
  const currentIdx = STATUS_FLOW.indexOf(order.status);
  const timeline = el('div', { class: 'timeline' }, ...STATUS_FLOW.map((s, i) => {
    const done = !isCancelled && i < currentIdx;
    const now = !isCancelled && i === currentIdx;
    return el('div', { class: `tl-step ${done ? 'done' : ''} ${now ? 'now' : ''}` },
      el('div', { class: 'tl-dot' }, icon('check')),
      el('div', {}, el('div', { class: 'tl-lbl' }, STATUS[s].label), now ? el('div', { class: 'tiny muted' }, 'الحالة الحالية') : null));
  }));
  if (isCancelled) timeline.appendChild(el('div', { class: 'tl-step fail' }, el('div', { class: 'tl-dot' }, icon('close')), el('div', {}, el('div', { class: 'tl-lbl' }, 'ملغي'), el('div', { class: 'tiny muted' }, 'تم إلغاء الطلب وإرجاع الكميات إلى المخزون'))));

  wrap.append(
    // header card
    el('div', { class: 'card col gap-10' },
      el('div', { class: 'row between wrap' },
        el('div', {}, el('div', { class: 'ltr bold', style: { fontSize: '18px' } }, order.order_number), el('div', { class: 'small muted' }, fmtDate(order.created_at))),
        statusChip(order.status)),
      el('div', { class: 'row wrap gap-6' },
        el('span', { class: 'chip outline' }, paymentLabel(order.payment_method)),
        el('span', { class: 'chip outline' }, `${items.reduce((s, i) => s + Number(i.quantity || 0), 0)} قطعة`)),
      timeline),
    // customer
    el('div', { class: 'card col gap-10' },
      el('h2', {}, 'بيانات العميل'),
      el('div', { class: 'row' },
        el('div', { class: 'avatar' }, order.customer_name ? order.customer_name.trim()[0] : '؟'),
        el('div', { class: 'grow' }, el('div', { class: 'bold' }, order.customer_name), el('div', { class: 'small muted ltr', style: { textAlign: 'right' } }, order.phone))),
      el('div', { class: 'row gap-6 wrap' },
        el('a', { class: 'btn sm ghost', href: 'tel:' + order.phone }, icon('phone'), 'اتصال'),
        el('a', { class: 'btn sm ghost', href: `https://wa.me/2${String(order.phone || '').replace(/^0/, '')}`, target: '_blank', rel: 'noopener' }, icon('whats'), 'واتساب')),
      el('div', { class: 'col gap-4' },
        el('div', { class: 'small' }, el('span', { class: 'muted' }, 'المحافظة: '), order.governorate || '—'),
        el('div', { class: 'small' }, el('span', { class: 'muted' }, 'المنطقة: '), order.area || '—'),
        el('div', { class: 'small' }, el('span', { class: 'muted' }, 'العنوان: '), order.address || '—'),
        order.notes ? el('div', { class: 'small' }, el('span', { class: 'muted' }, 'ملاحظات: '), order.notes) : null)),
    // items
    el('div', { class: 'card col gap-6' },
      el('h2', {}, 'المنتجات'),
      ...items.map(it => el('div', { class: 'item-line' },
        el('div', { class: 'im' }, it.image_url ? el('img', { src: it.image_url, alt: '' }) : null),
        el('div', { class: 'grow' },
          el('div', { class: 'nm' }, it.name),
          el('div', { class: 'meta' }, `${it.color_name || ''}${it.size ? ' · ' + it.size : ''} · ${it.quantity} × ${money(it.unit_price, cur)}`)),
        el('div', { class: 'bold small' }, money(it.line_total, cur))))),
    // totals
    el('div', { class: 'card' },
      el('div', { class: 'totals' },
        el('div', { class: 't-row' }, el('span', {}, 'المجموع الفرعي'), el('span', {}, money(order.subtotal, cur))),
        Number(order.discount) > 0 ? el('div', { class: 't-row' }, el('span', {}, 'الخصم' + (order.coupon_code ? ` (${order.coupon_code})` : '')), el('span', { class: 'neg' }, '-' + money(order.discount, cur))) : null,
        el('div', { class: 't-row' }, el('span', {}, 'التوصيل'), el('span', {}, Number(order.delivery_fee) > 0 ? money(order.delivery_fee, cur) : 'مجاني')),
        el('div', { class: 't-row total' }, el('span', {}, 'الإجمالي النهائي'), el('span', {}, money(order.total, cur))))),
    actionBox
  );

  const renderActions = () => {
    clear(actionBox);
    if (isCancelled || order.status === 'DELIVERED') {
      actionBox.appendChild(banner(order.status === 'DELIVERED' ? 'ok' : 'error', order.status === 'DELIVERED' ? 'تم تسليم الطلب بنجاح.' : 'هذا الطلب ملغي. الكميات تم إرجاعها للمخزون تلقائياً.'));
      return;
    }
    const next = NEXT_STEP[order.status];
    const card = el('div', { class: 'card col gap-10' },
      el('h2', {}, 'إدارة حالة الطلب'),
      !next ? banner('info', 'لا توجد خطوة تالية متاحة') : null,
      next ? el('button', { class: 'btn success block', onclick: async (e) => { e.target.disabled = true; await doUpdate(next.to, `تم تحديث الطلب إلى: ${STATUS[next.to].label}`); } }, icon(next.icon), next.label) : null,
      el('div', { class: 'row gap-6 wrap' },
        el('button', { class: 'btn ghost sm', onclick: () => openStatusModal(order, doUpdate) }, icon('edit'), 'تغيير الحالة يدوياً'),
        el('button', { class: 'btn danger-soft sm', onclick: () => {
          confirmDialog({
            title: 'إلغاء الطلب؟', message: 'سيتم تحويل حالة الطلب إلى «ملغي» وإرجاع الكميات إلى المخزون تلقائياً. لا يمكن إعادة فتح الطلب بعد الإلغاء.', confirmText: 'إلغاء الطلب', danger: true,
            onConfirm: async () => { await setOrderStatus(order, 'CANCELLED'); toast('تم إلغاء الطلب وإرجاع الكميات للمخزون', 'ok'); window.dispatchEvent(new HashChangeEvent('hashchange')); window.dispatchEvent(new CustomEvent('fe:orders-changed')); }
          });
        } }, icon('close'), 'إلغاء الطلب')));
    actionBox.appendChild(card);
    actionBox.appendChild(el('div', { class: 'tiny muted center' }, 'عند تغيير الحالة يُنشئ النظام إشعاراً للعميل في حسابه إذا كان مسجلاً للدخول.'));
  };
  renderActions();
  return wrap;
}

function openStatusModal(order, doUpdate) {
  const sel = el('select', { class: 'input' }, ...[...STATUS_FLOW, 'CANCELLED'].map(s => el('option', { value: s, selected: order.status === s }, STATUS[s].label + (s === 'CANCELLED' ? ' (يرجع المخزون)' : ''))));
  const m = openModal({
    title: 'تغيير حالة الطلب', body: [el('div', { class: 'field' }, el('label', {}, 'الحالة الجديدة'), sel), el('div', { class: 'hint' }, 'إلغاء الطلب يعيد الكميات إلى المخزون. الطلب الملغي لا يمكن إعادة فتحه.')],
    actions: [el('button', { class: 'btn ghost', onclick: () => m.close() }, 'إلغاء'), el('button', { class: 'btn', onclick: async () => { const v = sel.value; if (v === 'CANCELLED') { m.close(); confirmDialog({ title: 'إلغاء الطلب؟', message: 'سيتم إلغاء الطلب وإرجاع الكميات للمخزون.', confirmText: 'تأكيد الإلغاء', danger: true, onConfirm: async () => { await setOrderStatus(order, 'CANCELLED'); toast('تم إلغاء الطلب', 'ok'); window.dispatchEvent(new HashChangeEvent('hashchange')); window.dispatchEvent(new CustomEvent('fe:orders-changed')); } }); } else { m.close(); await doUpdate(v); } } }, 'تحديث الحالة')]
  });
}
