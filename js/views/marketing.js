import { el, icon, money, fmtDate, toast, banner, openModal, confirmDialog, emptyState, skeletonCards, field, setFieldError, compressImage, clear } from '../util.js?v=5';
import * as sb from '../sb.js?v=5';
import { state, route, navigate, setTopbar, setView, currency } from '../app.js?v=5';

function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso); if (isNaN(d)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function fromLocalInput(v) { if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d.toISOString(); }

route(/^\/marketing$/, async () => { navigate('/marketing/coupons', true); return null; });

function marketingTabs(active) {
  return el('div', { class: 'row gap-6 mb-12' },
    el('button', { class: `chip ${active === 'coupons' ? 'active' : ''}`, onclick: () => navigate('/marketing/coupons') }, icon('percent'), 'كوبونات الخصم'),
    el('button', { class: `chip ${active === 'banners' ? 'active' : ''}`, onclick: () => navigate('/marketing/banners') }, icon('megaphone'), 'بانرات الرئيسية'));
}

// ============================================================ COUPONS
route(/^\/marketing\/coupons$/, async () => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً.');
  const cur = currency();
  setTopbar('العروض والكوبونات', 'إنشاء أكواد خصم محددة المدة', { actions: [el('button', { class: 'btn sm', onclick: () => openCouponModal(null, () => load()) }, icon('plus'), 'كوبون')] });
  const wrap = el('div', { class: 'col gap-6 fade-in' });
  wrap.appendChild(marketingTabs('coupons'));
  const list = el('div', { class: 'col gap-10' });
  wrap.appendChild(list);
  setView(wrap);
  clear(list).appendChild(skeletonCards(2, 110));

  const isExpired = (c) => (c.ends_at && new Date(c.ends_at).getTime() < Date.now()) || (c.starts_at && new Date(c.starts_at).getTime() > Date.now()) || (c.usage_limit && c.used_count >= c.usage_limit);
  const load = async () => {
    try {
      const rows = await sb.from('coupons').select('*').eq('store_id', store.id).order('created_at', { ascending: false });
      const coupons = Array.isArray(rows) ? rows : [];
      clear(list);
      if (!coupons.length) {
        list.appendChild(el('div', { class: 'card' }, emptyState('percent', 'لا توجد كوبونات خصم', 'أنشئ كوبوناً مثل WELCOME10 بخصم 10% ويستطيع العملاء استخدامه من شاشة السلة في التطبيق. يتم التحقق من الكوبون وحساب الخصم داخل الخادم.',
          el('button', { class: 'btn', onclick: () => openCouponModal(null, () => load()) }, icon('plus'), 'إنشاء كوبون'))));
        return;
      }
      coupons.forEach(c => {
        const expired = isExpired(c);
        const valLbl = c.type === 'percent' ? `خصم ${Number(c.value)}%` : `خصم ${money(c.value, cur)}`;
        list.appendChild(el('div', { class: 'card col gap-6' },
          el('div', { class: 'row between' },
            el('div', { class: 'row gap-6' },
              el('span', { class: 'chip dark ltr', style: { fontSize: '14px', letterSpacing: '.5px' } }, c.code),
              el('span', { class: `chip ${!c.is_active || expired ? 'red' : 'green'}` }, !c.is_active ? 'موقوف' : expired ? 'منتهي/غير مفعل الآن' : 'فعّال')),
            el('div', { class: 'row gap-4' },
              el('button', { class: 'btn xs ghost', title: c.is_active ? 'إيقاف' : 'تفعيل', onclick: async () => { try { await sb.from('coupons').update({ is_active: !c.is_active }).eq('id', c.id).eq('store_id', store.id); toast(c.is_active ? 'تم إيقاف الكوبون' : 'تم تفعيل الكوبون', 'ok'); load(); } catch (e) { toast(e.message, 'err'); } } }, icon(c.is_active ? 'eyeOff' : 'eye')),
              el('button', { class: 'btn xs ghost', onclick: () => openCouponModal(c, () => load()) }, icon('edit')),
              el('button', { class: 'btn xs danger-soft', onclick: () => confirmDialog({ title: 'حذف الكوبون؟', message: `سيتم حذف الكوبون ${c.code} نهائياً.`, confirmText: 'حذف', danger: true, onConfirm: async () => { await sb.from('coupons').delete().eq('id', c.id).eq('store_id', store.id); toast('تم حذف الكوبون', 'ok'); load(); } }) }, icon('trash')))),
          el('div', { class: 'bold' }, valLbl),
          el('div', { class: 'small muted' },
            `الحد الأدنى للطلب: ${Number(c.min_total) > 0 ? money(c.min_total, cur) : 'بدون'}${c.max_discount ? ` · أقصى خصم: ${money(c.max_discount, cur)}` : ''} · الاستخدام: ${c.used_count}${c.usage_limit ? ' / ' + c.usage_limit : ''}`),
          el('div', { class: 'tiny muted' },
            `${c.starts_at ? 'من ' + fmtDate(c.starts_at) : 'يبدأ فوراً'} · ${c.ends_at ? 'حتى ' + fmtDate(c.ends_at) : 'بدون تاريخ انتهاء'}`)));
      });
    } catch (e) { clear(list).appendChild(el('div', { class: 'card' }, banner('error', e.message))); }
  };
  await load();
  return wrap;
});

function openCouponModal(existing, onSaved) {
  const cur = currency();
  const codeIn = el('input', { class: 'input ltr', placeholder: 'WELCOME10', value: existing?.code || '', maxlength: 24, style: { textTransform: 'uppercase' } });
  const typeSel = el('select', { class: 'input' }, el('option', { value: 'percent', selected: (existing?.type || 'percent') === 'percent' }, 'نسبة مئوية %'), el('option', { value: 'fixed', selected: existing?.type === 'fixed' }, `مبلغ ثابت (${cur})`));
  const valIn = el('input', { class: 'input', type: 'number', inputmode: 'decimal', min: '0', step: '1', placeholder: '10', value: existing?.value ?? '' });
  const minIn = el('input', { class: 'input', type: 'number', inputmode: 'decimal', min: '0', placeholder: '0', value: existing?.min_total ?? 0 });
  const maxIn = el('input', { class: 'input', type: 'number', inputmode: 'decimal', min: '0', placeholder: 'بدون حد أقصى', value: existing?.max_discount ?? '' });
  const startIn = el('input', { class: 'input', type: 'datetime-local', value: toLocalInput(existing?.starts_at) });
  const endIn = el('input', { class: 'input', type: 'datetime-local', value: toLocalInput(existing?.ends_at) });
  const limitIn = el('input', { class: 'input', type: 'number', min: '1', placeholder: 'بدون حد', value: existing?.usage_limit ?? '' });
  const activeIn = el('input', { type: 'checkbox', checked: existing ? existing.is_active !== false : true });
  const err = el('div');
  const valLbl = el('label', {}, typeSel.value === 'percent' ? 'نسبة الخصم (%) *' : `قيمة الخصم (${cur}) *`);
  typeSel.addEventListener('change', () => { valLbl.textContent = typeSel.value === 'percent' ? 'نسبة الخصم (%) *' : `قيمة الخصم (${cur}) *`; });
  const saveBtn = el('button', { class: 'btn', onclick: async () => {
    err.replaceChildren();
    const code = codeIn.value.trim().toUpperCase();
    let bad = false;
    setFieldError(codeIn, ''); setFieldError(valIn, '');
    if (!/^[A-Z0-9_-]{3,24}$/.test(code)) { setFieldError(codeIn, 'الكود 3-24 حرفاً إنجليزياً كبيراً/أرقاماً/شرطة (_ -) بدون مسافات'); bad = true; }
    const val = Number(valIn.value);
    if (!valIn.value || !isFinite(val) || val <= 0) { setFieldError(valIn, 'أدخل قيمة أكبر من صفر'); bad = true; }
    if (typeSel.value === 'percent' && val > 100) { setFieldError(valIn, 'النسبة لا يمكن أن تتجاوز 100%'); bad = true; }
    const starts = fromLocalInput(startIn.value), ends = fromLocalInput(endIn.value);
    if (starts && ends && new Date(ends) <= new Date(starts)) { err.appendChild(banner('error', 'تاريخ الانتهاء يجب أن يكون بعد تاريخ البداية')); bad = true; }
    if (bad) return;
    const payload = {
      store_id: state.store.id, code, type: typeSel.value, value: val,
      min_total: Number(minIn.value) || 0,
      max_discount: maxIn.value === '' ? null : Number(maxIn.value),
      starts_at: starts, ends_at: ends,
      usage_limit: limitIn.value === '' ? null : Math.floor(Number(limitIn.value)),
      is_active: activeIn.checked,
    };
    saveBtn.disabled = true;
    try {
      if (existing) await sb.from('coupons').update(payload).eq('id', existing.id).eq('store_id', state.store.id);
      else await sb.from('coupons').insert(payload);
      m.close(); toast(existing ? 'تم تحديث الكوبون' : 'تم إنشاء الكوبون وأصبح جاهزاً للاستخدام', 'ok');
      onSaved && await onSaved();
    } catch (e) { err.appendChild(banner('error', e.message || 'تعذر حفظ الكوبون')); saveBtn.disabled = false; }
  } }, existing ? 'حفظ التعديلات' : 'إنشاء الكوبون');
  const m = openModal({
    title: existing ? 'تعديل الكوبون' : 'كوبون جديد',
    body: [err, field('كود الخصم *', codeIn, 'أحرف إنجليزية كبيرة وأرقام، مثال: EID20'),
      field('نوع الخصم', typeSel), field('القيمة *', valIn, null), el('div', { class: 'grid2' }, field(`الحد الأدنى للطلب (${cur})`, minIn), field(`أقصى خصم (${cur})`, maxIn, 'اتركه فارغاً بدون حد')),
      el('div', { class: 'grid2' }, field('يبدأ من', startIn, 'اتركه فارغاً للبدء فوراً'), field('ينتهي في', endIn, 'اتركه فارغاً بدون انتهاء')),
      field('حد الاستخدام الكلي', limitIn, 'عدد المرات المسموح بها، اتركه فارغاً لغير محدود'),
      el('label', { class: 'switch' }, activeIn, el('span', { class: 'track' }), el('span', { class: 'sw-label' }, 'الكوبون مفعّل'))],
    actions: [el('button', { class: 'btn ghost', onclick: () => m.close() }, 'إلغاء'), saveBtn]
  });
}

// ============================================================ BANNERS
route(/^\/marketing\/banners$/, async () => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً.');
  setTopbar('العروض والبانرات', 'بانرات الصفحة الرئيسية في التطبيق', { actions: [el('button', { class: 'btn sm', onclick: () => openBannerModal(null, () => load()) }, icon('plus'), 'بانر')] });
  const wrap = el('div', { class: 'col gap-6 fade-in' });
  wrap.appendChild(marketingTabs('banners'));
  const list = el('div', { class: 'col gap-10' });
  wrap.appendChild(list);
  setView(wrap);
  clear(list).appendChild(skeletonCards(2, 140));

  const load = async () => {
    try {
      const rows = await sb.from('banners').select('*').eq('store_id', store.id).order('sort_order', { ascending: true });
      const banners = Array.isArray(rows) ? rows : [];
      clear(list);
      if (!banners.length) {
        list.appendChild(el('div', { class: 'card' }, emptyState('megaphone', 'لا توجد بانرات', 'أضف بانر عروض رئيسي يظهر أعلى الصفحة الرئيسية في تطبيق العملاء (صورة عريضة + عنوان + زر).',
          el('button', { class: 'btn', onclick: () => openBannerModal(null, () => load()) }, icon('plus'), 'إضافة بانر'))));
        return;
      }
      banners.forEach(b => {
        const cat = state.categories.find(c => c.id === b.target_category_id);
        list.appendChild(el('div', { class: 'card pad-0' },
          el('div', { style: { aspectRatio: '2/1', background: 'var(--surface-3)', position: 'relative', overflow: 'hidden' } },
            b.image_url ? el('img', { src: b.image_url, alt: b.title, style: { width: '100%', height: '100%', objectFit: 'cover' } }) : el('div', { class: 'ph', style: { height: '100%', display: 'grid', placeItems: 'center', color: 'var(--text-3)' } }, icon('image')),
            el('span', { class: `chip ${b.is_active ? 'green' : 'amber'}`, style: { position: 'absolute', top: '8px', right: '8px' } }, b.is_active ? 'ظاهر' : 'مخفي')),
          el('div', { class: 'col gap-6', style: { padding: '12px 14px 14px' } },
            el('div', { class: 'row between' },
              el('div', {}, el('div', { class: 'bold' }, b.title), el('div', { class: 'small muted' }, b.subtitle || '')),
              el('div', { class: 'row gap-4' },
                el('button', { class: 'btn xs ghost', title: b.is_active ? 'إخفاء' : 'إظهار', onclick: async () => { try { await sb.from('banners').update({ is_active: !b.is_active }).eq('id', b.id).eq('store_id', store.id); toast(b.is_active ? 'تم إخفاء البانر' : 'تم إظهار البانر', 'ok'); load(); } catch (e) { toast(e.message, 'err'); } } }, icon(b.is_active ? 'eyeOff' : 'eye')),
                el('button', { class: 'btn xs ghost', onclick: () => openBannerModal(b, () => load()) }, icon('edit')),
                el('button', { class: 'btn xs danger-soft', onclick: () => confirmDialog({ title: 'حذف البانر؟', message: `سيتم حذف بانر «${b.title}» نهائياً.`, confirmText: 'حذف', danger: true, onConfirm: async () => { await sb.from('banners').delete().eq('id', b.id).eq('store_id', store.id); toast('تم حذف البانر', 'ok'); load(); } }) }, icon('trash')))),
            el('div', { class: 'tiny muted' }, `الترتيب ${b.sort_order} · ${cat ? 'يفتح قسم: ' + cat.name : 'بدون قسم محدد'} · الزر: ${b.cta_label || 'تسوق الآن'}`))));
      });
    } catch (e) { clear(list).appendChild(el('div', { class: 'card' }, banner('error', e.message))); }
  };
  await load();
  return wrap;
});

function openBannerModal(existing, onSaved) {
  const titleIn = el('input', { class: 'input', placeholder: 'عنوان البانر (مثال: تخفيضات نهاية الموسم)', value: existing?.title || '', maxlength: 120 });
  const subIn = el('input', { class: 'input', placeholder: 'سطر فرعي (اختياري)', value: existing?.subtitle || '', maxlength: 160 });
  const ctaIn = el('input', { class: 'input', placeholder: 'نص الزر', value: existing?.cta_label || 'تسوق الآن' });
  const catSel = el('select', { class: 'input' }, el('option', { value: '' }, 'بدون قسم محدد'), ...state.categories.map(c => el('option', { value: c.id, selected: existing?.target_category_id === c.id }, c.name)));
  const sortIn = el('input', { class: 'input', type: 'number', value: String(existing?.sort_order ?? 0) });
  const activeIn = el('input', { type: 'checkbox', checked: existing ? existing.is_active !== false : true });
  const fileIn = el('input', { type: 'file', accept: 'image/*', class: 'hidden' });
  let newBlob = null;
  let previewUrl = existing?.image_url || '';
  const preview = el('div', { class: 'image-tile', style: { width: '100%', aspectRatio: '2/1', borderRadius: '14px' } }, previewUrl ? el('img', { src: previewUrl, alt: '' }) : el('div', { style: { display: 'grid', placeItems: 'center', height: '100%', color: 'var(--text-3)' } }, icon('image')));
  const pickBtn = el('button', { type: 'button', class: 'btn soft sm', onclick: () => fileIn.click() }, icon('upload'), previewUrl ? 'تغيير الصورة' : 'اختيار صورة البانر');
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0]; if (!f) return;
    try {
      newBlob = await compressImage(f, 1600, 0.86);
      previewUrl = URL.createObjectURL(newBlob);
      clear(preview).appendChild(el('img', { src: previewUrl, alt: '' }));
      pickBtn.textContent = 'تغيير الصورة';
    } catch (e) { toast(e.message, 'err'); }
  });
  const err = el('div');
  const saveBtn = el('button', { class: 'btn', onclick: async () => {
    err.replaceChildren(); setFieldError(titleIn, '');
    if (titleIn.value.trim().length < 1) { setFieldError(titleIn, 'عنوان البانر مطلوب'); return; }
    if (!existing && !newBlob) { err.appendChild(banner('error', 'يجب اختيار صورة للبانر')); return; }
    saveBtn.disabled = true;
    try {
      let imageUrl = existing?.image_url || '';
      if (newBlob) {
        saveBtn.innerHTML = ''; saveBtn.append(el('span', { class: 'spinner' }), document.createTextNode(' رفع الصورة…'));
        const path = `${state.store.id}/banners/${crypto.randomUUID ? crypto.randomUUID() : Date.now()}.jpg`;
        await sb.uploadImage('store-assets', path, newBlob);
        imageUrl = sb.publicUrl('store-assets', path);
      }
      const payload = { store_id: state.store.id, title: titleIn.value.trim(), subtitle: subIn.value.trim(), image_url: imageUrl, cta_label: ctaIn.value.trim() || 'تسوق الآن', target_category_id: catSel.value || null, sort_order: Number(sortIn.value) || 0, is_active: activeIn.checked };
      if (existing) await sb.from('banners').update(payload).eq('id', existing.id).eq('store_id', state.store.id);
      else await sb.from('banners').insert(payload);
      m.close(); toast(existing ? 'تم تحديث البانر' : 'تم حفظ البانر وسيظهر في تطبيق العملاء', 'ok');
      onSaved && await onSaved();
    } catch (e) { err.appendChild(banner('error', e.message || 'تعذر حفظ البانر')); saveBtn.disabled = false; saveBtn.textContent = existing ? 'حفظ التعديلات' : 'حفظ البانر'; }
  } }, existing ? 'حفظ التعديلات' : 'حفظ البانر');
  const m = openModal({
    title: existing ? 'تعديل البانر' : 'بانر جديد',
    body: [err, preview, pickBtn, fileIn, field('العنوان *', titleIn), field('السطر الفرعي', subIn),
      el('div', { class: 'grid2' }, field('نص الزر', ctaIn), field('القسم الذي يفتحه', catSel)), field('ترتيب العرض', sortIn),
      el('label', { class: 'switch' }, activeIn, el('span', { class: 'track' }), el('span', { class: 'sw-label' }, 'ظاهر في تطبيق العملاء')),
      el('div', { class: 'hint' }, 'المقاس الأفضل 1200×600 بكسل (عرضي 2:1).')],
    actions: [el('button', { class: 'btn ghost', onclick: () => m.close() }, 'إلغاء'), saveBtn]
  });
}
