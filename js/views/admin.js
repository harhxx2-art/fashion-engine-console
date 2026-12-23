import { el, icon, toast, banner, confirmDialog, emptyState, skeletonCards, clear, field, setFieldError } from '../util.js?v=6';
import * as sb from '../sb.js?v=6';
import { state, route, navigate, setTopbar, setView, reloadCategories, lowStockThreshold } from '../app.js?v=6';
import { openCategoryModal } from './products.js?v=6';

const ICON_LABELS = { man: 'رجالي', woman: 'حريمي', child: 'أطفال', shoe: 'أحذية', watch: 'إكسسوارات', category: 'عام' };

// ============================================================ CATEGORIES
route(/^\/categories$/, async () => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً.');
  setTopbar('الأقسام', 'تصنيفات المنتجات في المتجر', { actions: [el('button', { class: 'btn sm', onclick: () => openCategoryModal(async () => { await reloadCategories(); load(); }) }, icon('plus'), 'قسم')] });
  const wrap = el('div', { class: 'col gap-14 fade-in' });
  const list = el('div', { class: 'col gap-10' });
  wrap.appendChild(list);
  setView(wrap);
  clear(list).appendChild(skeletonCards(3, 76));

  const load = async () => {
    try {
      const [cats, prods] = await Promise.all([
        sb.from('categories').select('*').eq('store_id', store.id).order('sort_order', { ascending: true }),
        sb.from('products').select('id,category_id').eq('store_id', store.id),
      ]);
      state.categories = Array.isArray(cats) ? cats : [];
      const counts = {};
      (Array.isArray(prods) ? prods : []).forEach(p => counts[p.category_id] = (counts[p.category_id] || 0) + 1);
      clear(list);
      if (!state.categories.length) { list.appendChild(el('div', { class: 'card' }, emptyState('layers', 'لا توجد أقسام', 'أضف أقساماً مثل: رجالي، حريمي، أطفال، أحذية، إكسسوارات.', el('button', { class: 'btn', onclick: () => openCategoryModal(async () => { await reloadCategories(); load(); }) }, icon('plus'), 'إضافة قسم')))); return; }
      state.categories.forEach(c => {
        list.appendChild(el('div', { class: 'card' },
          el('div', { class: 'row' },
            el('div', { class: 'avatar' }, icon(c.icon || 'category')),
            el('div', { class: 'grow' },
              el('div', { class: 'row gap-6' }, el('span', { class: 'bold' }, c.name), c.is_active === false ? el('span', { class: 'chip amber' }, 'مخفي') : null),
              el('div', { class: 'small muted' }, `${ICON_LABELS[c.icon] || c.icon} · ${counts[c.id] || 0} منتج · ترتيب ${c.sort_order}`)),
            el('div', { class: 'row gap-4' },
              el('button', { class: 'btn xs ghost', title: c.is_active === false ? 'إظهار' : 'إخفاء', onclick: async () => {
                try { await sb.from('categories').update({ is_active: c.is_active === false }).eq('id', c.id).eq('store_id', store.id); toast(c.is_active === false ? 'تم إظهار القسم' : 'تم إخفاء القسم', 'ok'); await reloadCategories(); load(); }
                catch (e) { toast(e.message, 'err'); }
              } }, icon(c.is_active === false ? 'eye' : 'eyeOff')),
              el('button', { class: 'btn xs ghost', title: 'تعديل', onclick: () => openCategoryModal(async () => { await reloadCategories(); load(); }, c) }, icon('edit')),
              el('button', { class: 'btn xs danger-soft', title: 'حذف', onclick: () => confirmDialog({
                title: 'حذف القسم؟', message: `سيتم حذف قسم «${c.name}». إذا كان يحتوي منتجات فسيتم رفض الحذف لحماية البيانات.`, confirmText: 'حذف', danger: true,
                onConfirm: async () => {
                  try {
                    await sb.from('categories').delete().eq('id', c.id).eq('store_id', store.id);
                    toast('تم حذف القسم', 'ok'); await reloadCategories(); load();
                  } catch (e) {
                    if (/foreign key|23503|violates/i.test(e.message)) throw new Error('لا يمكن حذف القسم لوجود منتجات مرتبطة به. انقل المنتجات إلى قسم آخر أو احذفها أولاً.');
                    throw e;
                  }
                }
              }) }, icon('trash'))))));
      });
      list.appendChild(el('div', { class: 'tiny muted center' }, 'إخفاء القسم يمنعه من الظهور في تطبيق العملاء دون حذف منتجاته.'));
    } catch (e) { clear(list).appendChild(el('div', { class: 'card' }, banner('error', e.message))); }
  };
  await load();
  return wrap;
});

// ============================================================ STOCK
route(/^\/stock$/, async () => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً.');
  setTopbar('المخزون', 'متابعة الكميات وتحديثها', { actions: [el('button', { class: 'btn sm ghost', onclick: () => load(true) }, icon('refresh'))] });
  const wrap = el('div', { class: 'col gap-14 fade-in' });
  const stats = el('div', { class: 'stats' });
  const controls = el('div', { class: 'row wrap', style: { gap: '8px' } });
  const search = el('input', { class: 'input', placeholder: 'ابحث باسم المنتج…', type: 'search' });
  const onlyLow = el('button', { class: 'chip active' }, 'المنخفضة فقط');
  const list = el('div', { class: 'col gap-10' });
  controls.append(el('div', { class: 'searchbar grow' }, icon('search'), search), onlyLow);
  wrap.append(stats, controls, list);
  setView(wrap);
  let products = [], showAll = false;
  const threshold = lowStockThreshold();

  const load = async (notify = false) => {
    try {
      const res = await sb.from('products').select('id,name,is_active,product_images(url,sort_order),product_variants(id,color_name,color_hex,size,stock,is_active)').eq('store_id', store.id).order('name', { ascending: true });
      products = Array.isArray(res) ? res : [];
      render();
      if (notify) toast('تم تحديث المخزون', 'ok');
    } catch (e) { clear(list).appendChild(el('div', { class: 'card' }, banner('error', e.message))); }
  };

  const saveStock = async (v, newStock) => {
    const val = Math.max(0, Math.floor(Number(newStock) || 0));
    v.stock = val;
    try {
      await sb.from('product_variants').update({ stock: val }).eq('id', v.id).eq('store_id', store.id);
      toast('تم تحديث الكمية', 'ok');
    } catch (e) { toast(e.message || 'تعذر تحديث الكمية', 'err'); }
    render();
  };

  const render = () => {
    let all = [];
    products.forEach(p => (p.product_variants || []).filter(v => v.is_active !== false).forEach(v => all.push({ p, v })));
    const low = all.filter(({ v }) => Number(v.stock) <= threshold);
    const out = all.filter(({ v }) => Number(v.stock) === 0);
    const units = all.reduce((s, { v }) => s + Number(v.stock || 0), 0);
    clear(stats);
    const card = (cls, ic, val, lbl) => el('div', { class: `stat ${cls}` }, el('div', { class: 'row between' }, el('div', { class: 'stat-ico' }, icon(ic)), el('div', { class: 'val' }, String(val))), el('div', { class: 'lbl' }, lbl));
    stats.append(card('gold', 'box', units, 'إجمالي القطع'), card('amber', 'alert', low.length, 'خيارات منخفضة'), card('red', 'close', out.length, 'خيارات نفدت'), card('blue', 'layers', all.length, 'إجمالي الخيارات'));
    onlyLow.classList.toggle('active', !showAll);
    onlyLow.textContent = showAll ? 'عرض المنخفضة فقط' : 'عرض كل الخيارات';
    const q = search.value.trim().toLowerCase();
    const rows = (showAll ? all : low).filter(({ p, v }) => !q || String(p.name).toLowerCase().includes(q));
    clear(list);
    if (!rows.length) {
      list.appendChild(el('div', { class: 'card' }, emptyState('chart', showAll ? 'لا توجد خيارات' : 'المخزون بحالة جيدة', showAll ? 'أضف منتجات ومقاسات أولاً.' : `لا توجد خيارات بكمية ${threshold} أو أقل.`, el('button', { class: 'btn soft sm', onclick: () => { showAll = true; render(); } }, 'عرض كل المخزون'))));
      return;
    }
    const box = el('div', { class: 'card pad-0' });
    rows.forEach(({ p, v }) => {
      const img = (p.product_images || []).sort((a, b) => a.sort_order - b.sort_order)[0]?.url;
      const cls = Number(v.stock) === 0 ? 'red' : Number(v.stock) <= threshold ? 'amber' : '';
      box.appendChild(el('div', { class: 'order-row', style: { flexWrap: 'wrap' } },
        el('div', { class: 'item-line', style: { padding: 0, border: 'none', flex: '1 1 160px', minWidth: '0' } },
          el('div', { class: 'im' }, img ? el('img', { src: img, alt: '' }) : null),
          el('div', { class: 'grow' },
            el('div', { class: 'nm ellipsis' }, p.name),
            el('div', { class: 'meta row gap-4' }, el('span', { class: 'color-dot', style: { width: '14px', height: '14px', borderRadius: '5px', background: v.color_hex || '#888' } }), `${v.color_name} · مقاس ${v.size}`),
            !p.is_active ? el('span', { class: 'chip amber', style: { marginTop: '4px' } }, 'مسودة') : null)),
        el('div', { class: 'row gap-6' },
          el('span', { class: `chip ${cls}` }, Number(v.stock) === 0 ? 'نفد' : `${v.stock} متبقي`),
          el('button', { class: 'btn icon sm ghost', title: 'تقليل', disabled: Number(v.stock) <= 0, onclick: () => saveStock(v, Number(v.stock) - 1) }, icon('minus')),
          el('input', { class: 'input', type: 'number', inputmode: 'numeric', min: '0', value: String(v.stock), style: { width: '76px', minHeight: '36px', padding: '5px 8px', textAlign: 'center' }, 'aria-label': 'الكمية', onchange: (e) => saveStock(v, e.target.value) }),
          el('button', { class: 'btn icon sm ghost', title: 'زيادة', onclick: () => saveStock(v, Number(v.stock) + 1) }, icon('plus')))));
    });
    list.appendChild(box);
    list.appendChild(el('div', { class: 'tiny muted center' }, `حد التنبيه الحالي: ${threshold} قطعة (يمكن تغييره من إعدادات المتجر) · عند إلغاء طلب تُرجع الكميات تلقائياً`));
  };
  search.addEventListener('input', render);
  onlyLow.addEventListener('click', () => { showAll = !showAll; render(); });
  clear(list).appendChild(skeletonCards(3, 70));
  await load();
  return wrap;
});
