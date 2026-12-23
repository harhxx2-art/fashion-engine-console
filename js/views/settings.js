import { el, icon, toast, banner, field, setFieldError, compressImage, clear } from '../util.js?v=5';
import * as sb from '../sb.js?v=5';
import { state, route, navigate, setTopbar, setView, reloadSettings, reloadCategories, emit, currency } from '../app.js?v=5';

const DEFAULT_COLORS = { primary: '#1C1C1E', secondary: '#B8935A', background: '#F6F5F2', offer: '#1F8A5B', primaryDark: '#E3C48A', backgroundDark: '#0F1012' };
const COLOR_LABELS = [
  ['primary', 'اللون الأساسي (الوضع الفاتح)'], ['secondary', 'اللون الثانوي (ذهبي/لمسة مميزة)'], ['background', 'خلفية الوضع الفاتح'],
  ['offer', 'لون العروض والخصومات'], ['primaryDark', 'اللون الأساسي (الوضع الداكن)'], ['backgroundDark', 'خلفية الوضع الداكن'],
];

function section(title, subtitle, ...children) {
  return el('div', { class: 'card col gap-14' }, el('div', {}, el('h2', {}, title), subtitle ? el('div', { class: 'small muted' }, subtitle) : null), ...children);
}

route(/^\/settings$/, async () => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً من إدارة المنظومة.');
  setTopbar('إعدادات المتجر', 'الهوية والألوان والتوصيل والطلبات');
  if (!state.settings) { try { await reloadSettings(); } catch {} }
  const s = state.settings || {};
  const wrap = el('div', { class: 'col gap-14 fade-in' });

  // ---------------- Identity ----------------
  const f = {
    name: el('input', { class: 'input', value: store.name || '' }),
    app_name: el('input', { class: 'input', value: store.app_name || '' }),
    owner_name: el('input', { class: 'input', value: store.owner_name || '' }),
    tagline: el('input', { class: 'input', value: store.tagline || '' }),
    description: el('textarea', { class: 'input', value: store.description || '' }),
    phone: el('input', { class: 'input ltr', inputmode: 'tel', value: store.phone || '' }),
    whatsapp: el('input', { class: 'input ltr', inputmode: 'tel', value: store.whatsapp || '' }),
    address: el('input', { class: 'input', value: store.address || '' }),
  };
  let logoUrl = store.logo_url || '';
  const logoFile = el('input', { type: 'file', accept: 'image/*', class: 'hidden' });
  const logoPrev = el('div', { class: 'image-tile', style: { width: '84px', height: '84px', borderRadius: '22px' } }, logoUrl ? el('img', { src: logoUrl, alt: '' }) : el('div', { style: { display: 'grid', placeItems: 'center', height: '100%', fontWeight: '800', fontSize: '26px', color: 'var(--gold)', background: 'var(--primary)' } }, (store.app_name || 'F')[0]));
  let newLogoBlob = null;
  logoFile.addEventListener('change', async () => {
    const file = logoFile.files?.[0]; if (!file) return;
    try {
      newLogoBlob = await compressImage(file, 600, 0.9);
      clear(logoPrev).appendChild(el('img', { src: URL.createObjectURL(newLogoBlob), alt: '' }));
    } catch (e) { toast(e.message, 'err'); }
  });
  const idErr = el('div');
  const idSave = el('button', { class: 'btn', onclick: async () => {
    idErr.replaceChildren();
    setFieldError(f.name, ''); setFieldError(f.app_name, '');
    if (f.name.value.trim().length < 2) { setFieldError(f.name, 'اسم النشاط مطلوب'); return; }
    if (f.app_name.value.trim().length < 1) { setFieldError(f.app_name, 'اسم التطبيق مطلوب'); return; }
    idSave.disabled = true;
    try {
      if (newLogoBlob) {
        idSave.innerHTML = ''; idSave.append(el('span', { class: 'spinner' }), document.createTextNode(' رفع الشعار…'));
        const path = `${store.id}/logo-${Date.now()}.jpg`;
        await sb.uploadImage('store-assets', path, newLogoBlob);
        logoUrl = sb.publicUrl('store-assets', path); newLogoBlob = null;
      }
      const payload = { name: f.name.value.trim(), app_name: f.app_name.value.trim(), owner_name: f.owner_name.value.trim(), tagline: f.tagline.value.trim(), description: f.description.value.trim(), phone: f.phone.value.trim(), whatsapp: f.whatsapp.value.trim(), address: f.address.value.trim(), logo_url: logoUrl };
      await sb.from('stores').update(payload).eq('id', store.id);
      Object.assign(state.store, payload);
      toast('تم حفظ بيانات المتجر — ستظهر في التطبيق عند تحديث الصفحة الرئيسية', 'ok');
      emit('store-updated');
    } catch (e) { idErr.appendChild(banner('error', e.message || 'تعذر حفظ البيانات')); idSave.disabled = false; idSave.textContent = 'حفظ بيانات المتجر'; }
  } }, icon('check'), 'حفظ بيانات المتجر');

  wrap.appendChild(section('هوية المتجر', 'الاسم والوصف وبيانات التواصل. تُقرأ مباشرة من قاعدة البيانات ويحدّثها تطبيق العملاء تلقائياً.',
    el('div', { class: 'row' }, logoPrev, el('div', { class: 'col gap-6' }, el('button', { class: 'btn soft sm', onclick: () => logoFile.click() }, icon('upload'), 'تغيير الشعار'), el('div', { class: 'tiny muted' }, 'يظهر داخل التطبيق. لتغيير أيقونة التطبيق نفسها أعد بناء APK.'))),
    logoFile, idErr,
    el('div', { class: 'grid2' }, field('اسم النشاط *', f.name), field('اسم التطبيق *', f.app_name)),
    el('div', { class: 'grid2' }, field('اسم صاحب المتجر', f.owner_name), field('العبارة التعريفية', f.tagline)),
    field('وصف المتجر', f.description),
    el('div', { class: 'grid2' }, field('رقم الهاتف', f.phone), field('رقم واتساب', f.whatsapp, 'بصيغة 2010xxxxxxx')),
    field('العنوان', f.address),
    el('div', { class: 'row' }, idSave)));

  // ---------------- Theme ----------------
  const colors = { ...DEFAULT_COLORS, ...(s.primary_color ? { primary: s.primary_color, secondary: s.secondary_color, background: s.background_color, offer: s.offer_color, primaryDark: s.primary_dark, backgroundDark: s.background_dark } : {}) };
  const preview = el('div', { class: 'theme-preview' });
  const colorInputs = {};
  const renderPreview = () => {
    clear(preview);
    const store_ = state.store || {};
    const logo = store.logo_url;
    preview.append(
      el('div', { class: 'tp-top', style: { background: colors.primary, color: contrast(colors.primary) } },
        el('div', { class: 'tp-logo', style: { background: colors.secondary, color: contrast(colors.secondary) } }, logo ? el('img', { src: logo, alt: '', style: { width: '100%', height: '100%', objectFit: 'cover', borderRadius: '13px' } }) : (store_.app_name || 'F')[0]),
        el('div', {}, el('div', { class: 'bold' }, store_.app_name || 'اسم المتجر'), el('div', { class: 'tiny', style: { opacity: .8 } }, store_.tagline || 'عبارة تعريفية'))),
      el('div', { class: 'tp-body', style: { background: colors.background } },
        el('span', { class: 'tp-pill', style: { background: colors.secondary, color: contrast(colors.secondary) } }, 'تسوق الآن'),
        el('span', { class: 'tp-pill', style: { background: colors.offer, color: contrast(colors.offer) } }, 'خصم 20%'),
        el('span', { class: 'tp-pill', style: { background: colors.primary, color: contrast(colors.primary) } }, 'المنتجات')));
  };
  renderPreview();
  const colorWrap = el('div', { class: 'grid2' });
  COLOR_LABELS.forEach(([key, label]) => {
    const hexLbl = el('span', { class: 'code' }, colors[key].toUpperCase());
    const inp = el('input', { type: 'color', value: colors[key], 'aria-label': label });
    const txt = el('input', { class: 'input ltr', value: colors[key].toUpperCase(), style: { minHeight: '38px', padding: '6px 10px', width: '104px', fontSize: '12px' } });
    const set = (v) => { if (!/^#[0-9a-fA-F]{6}$/.test(v)) return; colors[key] = v.toUpperCase(); inp.value = v; txt.value = v.toUpperCase(); preview.querySelectorAll('.tp-top,.tp-body'); renderPreview(); };
    inp.addEventListener('input', () => set(inp.value));
    txt.addEventListener('change', () => { if (/^#[0-9a-fA-F]{6}$/.test(txt.value.trim())) set(txt.value.trim()); else txt.value = colors[key]; });
    colorInputs[key] = { inp, txt };
    colorWrap.appendChild(el('div', { class: 'swatch-row' }, inp, el('div', { class: 'grow' }, el('div', { class: 'small bold' }, label), hexLbl), txt));
  });
  const resetColors = () => { Object.entries(DEFAULT_COLORS).forEach(([k, v]) => { colors[k] = v; colorInputs[k].inp.value = v; colorInputs[k].txt.value = v; }); renderPreview(); };
  const themeSave = el('button', { class: 'btn', onclick: async () => {
    themeSave.disabled = true;
    try {
      const payload = { primary_color: colors.primary, secondary_color: colors.secondary, background_color: colors.background, offer_color: colors.offer, primary_dark: colors.primaryDark, background_dark: colors.backgroundDark };
      await sb.from('store_settings').update(payload).eq('store_id', store.id);
      await reloadSettings();
      toast('تم حفظ الألوان — ستظهر في تطبيق العملاء عند تحديث الصفحة الرئيسية', 'ok');
    } catch (e) { toast(e.message || 'تعذر حفظ الألوان', 'err'); }
    themeSave.disabled = false;
  } }, icon('check'), 'حفظ الألوان');
  wrap.appendChild(section('ألوان وهوية التطبيق', 'تُطبَّق فوراً على واجهة تطبيق العملاء (فاتح وداكن) بدون إعادة بناء APK.', preview, colorWrap,
    el('div', { class: 'row' }, themeSave, el('button', { class: 'btn ghost', onclick: resetColors }, 'استعادة الافتراضي'))));

  // ---------------- Delivery ----------------
  const dFee = el('input', { class: 'input', type: 'number', min: '0', step: '1', value: String(s.delivery_fee ?? 60) });
  const dFree = el('input', { class: 'input', type: 'number', min: '0', step: '1', value: String(s.free_delivery_threshold ?? 1500) });
  const dNote = el('input', { class: 'input', value: s.delivery_note || '' });
  const dGovs = el('textarea', { class: 'input', placeholder: 'كل محافظة في سطر (اختياري)', value: Array.isArray(s.delivery_governorates) ? s.delivery_governorates.join('\n') : '' });
  const lowIn = el('input', { class: 'input', type: 'number', min: '0', max: '10000', value: String(s.low_stock_threshold ?? 5) });
  const deliverySave = el('button', { class: 'btn', onclick: async () => {
    deliverySave.disabled = true;
    try {
      const govs = dGovs.value.split(/[\n,،]+/).map(x => x.trim()).filter(Boolean);
      const payload = { delivery_fee: Math.max(0, Number(dFee.value) || 0), free_delivery_threshold: Math.max(0, Number(dFree.value) || 0), delivery_note: dNote.value.trim(), delivery_governorates: govs, low_stock_threshold: Math.max(0, Math.floor(Number(lowIn.value) || 0)) };
      await sb.from('store_settings').update(payload).eq('store_id', store.id);
      await reloadSettings();
      toast('تم حفظ إعدادات التوصيل', 'ok');
    } catch (e) { toast(e.message || 'تعذر الحفظ', 'err'); }
    deliverySave.disabled = false;
  } }, icon('check'), 'حفظ إعدادات التوصيل');
  wrap.appendChild(section('التوصيل والمخزون', 'تُحسب تكلفة التوصيل داخل الخادم من هذه القيم عند إنشاء الطلب.',
    el('div', { class: 'grid2' }, field(`تكلفة التوصيل (${currency()})`, dFee), field(`حد الشحن المجاني (${currency()})`, dFree, '0 = بدون شحن مجاني')),
    field('ملاحظة التوصيل الظاهرة للعميل', dNote),
    field('المحافظات المتاحة للتوصيل', dGovs, 'اتركها فارغة لعرض القائمة الافتراضية في التطبيق'),
    field('حد التنبيه للمخزون المنخفض', lowIn, 'يظهر تنبيه في لوحة التحكم عند وصول أي خيار لهذا الحد أو أقل'),
    el('div', { class: 'row' }, deliverySave)));

  // ---------------- Orders ----------------
  const minIn = el('input', { class: 'input', type: 'number', min: '0', value: String(s.min_order_total ?? 0) });
  const codIn = el('input', { type: 'checkbox', checked: s.allow_cod !== false });
  const pickIn = el('input', { type: 'checkbox', checked: s.allow_pickup !== false });
  const pickAddr = el('input', { class: 'input', value: s.pickup_address || '' });
  const ordersSave = el('button', { class: 'btn', onclick: async () => {
    ordersSave.disabled = true;
    try {
      const payload = { min_order_total: Math.max(0, Number(minIn.value) || 0), allow_cod: codIn.checked, allow_pickup: pickIn.checked, pickup_address: pickAddr.value.trim() };
      await sb.from('store_settings').update(payload).eq('store_id', store.id);
      await reloadSettings();
      toast('تم حفظ إعدادات الطلبات', 'ok');
    } catch (e) { toast(e.message || 'تعذر الحفظ', 'err'); }
    ordersSave.disabled = false;
  } }, icon('check'), 'حفظ إعدادات الطلبات');
  wrap.appendChild(section('إعدادات الطلبات', 'طرق الدفع المتاحة حالياً: الدفع عند الاستلام والدفع في المحل فقط.',
    field(`الحد الأدنى لقيمة الطلب (${currency()})`, minIn, '0 = بدون حد أدنى'),
    el('label', { class: 'switch' }, codIn, el('span', { class: 'track' }), el('span', { class: 'sw-label' }, 'تفعيل الدفع عند الاستلام')),
    el('label', { class: 'switch' }, pickIn, el('span', { class: 'track' }), el('span', { class: 'sw-label' }, 'تفعيل الدفع في المحل (استلام من الفرع)')),
    field('عنوان الاستلام من المحل', pickAddr),
    el('div', { class: 'row' }, ordersSave)));

  wrap.appendChild(el('div', { class: 'card flat col gap-6' },
    el('h3', {}, 'بيانات الربط الفنية'),
    el('div', { class: 'small muted' }, 'معرف المتجر (Store ID): ', el('span', { class: 'ltr bold' }, store.id)),
    el('div', { class: 'small muted' }, 'المعرف المختصر: ', el('span', { class: 'ltr bold' }, store.slug)),
    el('div', { class: 'tiny muted' }, 'هذه البيانات تربط تطبيق العملاء ولوحة التحكم بنفس المتجر. لا تشاركها مع متجر آخر.')));
  wrapperAppend(wrap);
  return wrap;
});

function wrapperAppend(wrap) {
  const view = () => document.getElementById('view');
  // nothing extra: the returned node is mounted by the router
}
function contrast(hex) {
  try {
    const h = hex.replace('#', ''); const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.58 ? '#161618' : '#ffffff';
  } catch { return '#ffffff'; }
}
