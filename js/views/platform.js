import { el, icon, toast, banner, openModal, field, setFieldError, slugify, downloadText, copyText, fmtDate, clear, emptyState, skeletonCards } from '../util.js?v=7';
import * as sb from '../sb.js?v=7';
import { state, route, navigate, setTopbar, setView, loadContext, emit } from '../app.js?v=7';

const DEFAULT_COLORS = { primary: '#1C1C1E', secondary: '#B8935A', background: '#F6F5F2', offer: '#1F8A5B', primaryDark: '#E3C48A', backgroundDark: '#0F1012' };
const DEFAULT_CATS = [{ name: 'رجالي', icon: 'man' }, { name: 'حريمي', icon: 'woman' }, { name: 'أطفال', icon: 'child' }, { name: 'أحذية', icon: 'shoe' }, { name: 'إكسسوارات', icon: 'watch' }];
const ICONS = [['man', 'رجالي'], ['woman', 'حريمي'], ['child', 'أطفال'], ['shoe', 'أحذية'], ['watch', 'إكسسوارات'], ['category', 'عام']];

export function requirePlatform() {
  if (!state.isPlatformAdmin) throw new Error('هذه الصفحة مخصصة لمدير المنظومة فقط');
}

export function applicationIdFor(slug) { return 'com.fashionengine.' + String(slug || '').replace(/[^a-z0-9]/g, ''); }

export function buildStoreProfile(store, settings, categories) {
  const cfg = sb.getConfig();
  return {
    slug: store.slug,
    storeId: store.id,
    applicationId: applicationIdFor(store.slug),
    appName: store.app_name,
    businessName: store.name,
    ownerName: store.owner_name || '',
    tagline: store.tagline || '',
    description: store.description || '',
    logo: '',
    colors: {
      primary: settings.primary_color || DEFAULT_COLORS.primary,
      secondary: settings.secondary_color || DEFAULT_COLORS.secondary,
      background: settings.background_color || DEFAULT_COLORS.background,
      offer: settings.offer_color || DEFAULT_COLORS.offer,
      primaryDark: settings.primary_dark || DEFAULT_COLORS.primaryDark,
      backgroundDark: settings.background_dark || DEFAULT_COLORS.backgroundDark,
    },
    phone: store.phone || '',
    whatsapp: store.whatsapp || '',
    address: store.address || '',
    currency: store.currency || 'ج.م',
    delivery: {
      fee: Number(settings.delivery_fee ?? 60),
      freeThreshold: Number(settings.free_delivery_threshold ?? 1500),
      note: settings.delivery_note || 'التوصيل خلال 2-4 أيام عمل',
      governorates: Array.isArray(settings.delivery_governorates) ? settings.delivery_governorates : [],
    },
    orders: {
      minTotal: Number(settings.min_order_total ?? 0),
      allowCod: settings.allow_cod !== false,
      allowPickup: settings.allow_pickup !== false,
      pickupAddress: settings.pickup_address || '',
    },
    categories: (categories || []).filter(c => c.is_active !== false).map(c => ({ name: c.name, icon: c.icon || 'category' })),
    versionCode: 1,
    versionName: '1.0.0',
    supabase: { url: cfg.url, anonKey: cfg.anonKey },
  };
}

function buildCommand(slug) { return `bash scripts/build_store.sh stores/${slug}/${slug}.store.json`; }

function downloadProfile(profile) {
  if (!sb.isConfigured()) { toast('اربط Supabase أولاً', 'err'); return; }
  downloadText(`${profile.slug}.store.json`, JSON.stringify(profile, null, 2));
  toast('تم تنزيل ملف تعريف المتجر — استخدمه في سطر بناء APK', 'ok');
}

function openBuildHelp(profile) {
  const cmd = buildCommand(profile.slug);
  const body = el('div', { class: 'col gap-14' },
    el('div', { class: 'steps' },
      el('div', { class: 'step-item' }, el('div', { class: 'step-num' }, '1'), el('div', {}, el('div', { class: 'bold small' }, 'نزّل ملف تعريف المتجر'), el('div', { class: 'small muted' }, 'اضغط زر التنزيل بالأسفل (ملف JSON يحتوي الاسم والألوان ومعرف المتجر ومفتاح anon العام).'))),
      el('div', { class: 'step-item' }, el('div', { class: 'step-num' }, '2'), el('div', {}, el('div', { class: 'bold small' }, 'احفظ الملف داخل مجلد المشروع'), el('div', { class: 'small muted' }, `ضعه في المسار: `, el('span', { class: 'ltr' }, `stores/${profile.slug}/${profile.slug}.store.json`)))),
      el('div', { class: 'step-item' }, el('div', { class: 'step-num' }, '3'), el('div', {}, el('div', { class: 'bold small' }, 'شغّل أمر البناء من Terminal المشروع'), el('div', { class: 'code-block mt-8' }, cmd), el('button', { class: 'btn xs ghost mt-8', onclick: () => copyText(cmd) }, icon('copy'), 'نسخ الأمر'))),
      el('div', { class: 'step-item' }, el('div', { class: 'step-num' }, '4'), el('div', {}, el('div', { class: 'bold small' }, 'ثبّت APK على هاتف العميل'), el('div', { class: 'small muted' }, 'الناتج يظهر في مجلد dist باسم التطبيق. كل متجر يحصل على Application ID مستقل وأيقونة واسم وشعار خاص به، ويقرأ المنتجات والألوان من نفس قاعدة البيانات.')))),
    el('div', { class: 'banner info' }, icon('info'), el('div', {}, 'ملف التعريف يحتوي فقط على مفتاح anon العام (آمن للنشر). لا تضع service_role key في أي ملف أو تطبيق.')),
  );
  const m = openModal({ title: 'بناء APK مستقل للمتجر', body, actions: [
    el('button', { class: 'btn ghost', onclick: () => m.close() }, 'إغلاق'),
    el('button', { class: 'btn', onclick: () => { downloadProfile(profile); } }, icon('download'), 'تنزيل ملف التعريف'),
  ] });
}

// ============================================================ STORE LIST
route(/^\/platform$/, async () => {
  requirePlatform();
  setTopbar('المنظومة — المتاجر', 'إنشاء وإدارة متاجر العملاء (Business Engine)', { actions: [el('button', { class: 'btn sm', onclick: () => openCreateStore() }, icon('plus'), 'متجر جديد')] });
  const wrap = el('div', { class: 'col gap-14 fade-in' });
  const list = el('div', { class: 'col gap-12' });
  wrap.append(
    el('div', { class: 'banner info' }, icon('sparkles'), el('div', {}, 'كل متجر يحصل على Store ID فريد. المنتجات والطلبات والعملاء معزولون أمنياً بقاعدة البيانات (RLS)، وكل متجر يُبنى كتطبيق Android مستقل باسمه وأيقونته وألوانه.')),
    list);
  setView(wrap);
  clear(list).appendChild(skeletonCards(2, 150));

  const load = async () => {
    try {
      const stores = await sb.from('stores').select('*').order('created_at', { ascending: false });
      clear(list);
      if (!stores.length) { list.appendChild(el('div', { class: 'card' }, emptyState('store', 'لا توجد متاجر بعد', 'ابدأ بإنشاء أول متجر: اسم النشاط، اسم التطبيق، حساب صاحب المتجر، الألوان وإعدادات التوصيل.', el('button', { class: 'btn', onclick: () => openCreateStore() }, icon('plus'), 'إنشاء أول متجر')))); return; }
      for (const st of stores) {
        const settings = await sb.from('store_settings').select('*').eq('store_id', st.id).maybeSingle();
        const cats = await sb.from('categories').select('name,icon,is_active').eq('store_id', st.id);
        const profile = buildStoreProfile(st, settings || {}, cats || []);
        const logoStyle = { background: profile.colors.primary, color: profile.colors.secondary };
        list.appendChild(el('div', { class: 'card store-card' },
          el('div', { class: 'sc-head' },
            el('div', { class: 'sc-logo', style: logoStyle }, st.logo_url ? el('img', { src: st.logo_url, alt: '', style: { width: '100%', height: '100%', objectFit: 'cover', borderRadius: '14px' } }) : (st.app_name || 'S')[0]),
            el('div', { class: 'grow' },
              el('div', { class: 'row gap-6 wrap' }, el('span', { class: 'bold' }, st.app_name), el('span', { class: `chip ${st.is_active ? 'green' : 'amber'}` }, st.is_active ? 'نشط' : 'موقوف')),
              el('div', { class: 'small muted' }, `${st.name} · ${st.slug}`)),
            el('div', { class: 'small muted' }, fmtDate(st.created_at, false))),
          el('div', { class: 'small muted' }, `Application ID: `, el('span', { class: 'ltr bold' }, profile.applicationId)),
          el('div', { class: 'tiny muted ltr', style: { textAlign: 'right' } }, `Store ID: ${st.id}`),
          el('div', { class: 'row wrap gap-6' },
            el('button', { class: 'btn sm', onclick: () => openBuildHelp(profile) }, icon('download'), 'بناء APK'),
            el('button', { class: 'btn sm ghost', onclick: () => downloadProfile(profile) }, icon('download'), 'ملف التعريف'),
            el('button', { class: 'btn sm ghost', onclick: () => copyText(st.id) }, icon('copy'), 'نسخ Store ID'),
            el('a', { class: 'btn sm ghost', href: `#/platform/${st.id}` }, icon('eye'), 'تفاصيل')),
          el('div', { class: 'tiny muted' }, `${(cats || []).length} قسم · ${st.owner_name ? 'صاحب المتجر: ' + st.owner_name : 'لم يُحدد اسم المالك'}`)));
      }
    } catch (e) { clear(list).appendChild(el('div', { class: 'card' }, banner('error', e.message))); }
  };
  await load();
  return wrap;
});

// ============================================================ STORE DETAIL
route(/^\/platform\/([^/]+)$/, async ({ params }) => {
  requirePlatform();
  const id = params[0];
  setTopbar('تفاصيل المتجر', 'بيانات المتجر وإدارة وصول صاحبه', { back: () => navigate('/platform') });
  setView(skeletonCards(2, 140));
  let st, settings, cats, admins;
  try {
    st = (await sb.from('stores').select('*').eq('id', id).limit(1))[0];
    if (st) {
      [settings, cats, admins] = await Promise.all([
        sb.from('store_settings').select('*').eq('store_id', id).maybeSingle(),
        sb.from('categories').select('*').eq('store_id', id).order('sort_order', { ascending: true }),
        sb.from('store_admins').select('id,user_id,role,created_at').eq('store_id', id),
      ]);
    }
  } catch (e) { return el('div', { class: 'card' }, banner('error', e.message)); }
  if (!st) return emptyState('store', 'المتجر غير موجود', '', el('button', { class: 'btn', onclick: () => navigate('/platform') }, 'العودة للمتاجر'));
  const profile = buildStoreProfile(st, settings || {}, cats || []);
  const activeIn = el('input', { type: 'checkbox', checked: st.is_active });
  const activeSave = el('button', { class: 'btn sm', onclick: async () => {
    try { await sb.from('stores').update({ is_active: activeIn.checked }).eq('id', st.id); st.is_active = activeIn.checked; toast(activeIn.checked ? 'تم تفعيل المتجر' : 'تم إيقاف المتجر مؤقتاً', 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  } }, 'حفظ حالة المتجر');
  return el('div', { class: 'col gap-14 fade-in' },
    el('div', { class: 'card col gap-10' },
      el('div', { class: 'row between' }, el('h2', {}, st.app_name), el('span', { class: `chip ${st.is_active ? 'green' : 'amber'}` }, st.is_active ? 'نشط' : 'موقوف')),
      el('div', { class: 'col gap-4 small' },
        el('div', {}, el('span', { class: 'muted' }, 'اسم النشاط: '), st.name),
        el('div', {}, el('span', { class: 'muted' }, 'المعرف المختصر: '), el('span', { class: 'ltr' }, st.slug)),
        el('div', {}, el('span', { class: 'muted' }, 'Application ID: '), el('span', { class: 'ltr bold' }, profile.applicationId)),
        el('div', {}, el('span', { class: 'muted' }, 'Store ID: '), el('span', { class: 'ltr tiny' }, st.id)),
        el('div', {}, el('span', { class: 'muted' }, 'الهاتف: '), st.phone || '—'),
        el('div', {}, el('span', { class: 'muted' }, 'العنوان: '), st.address || '—')),
      el('div', { class: 'row wrap' },
        el('button', { class: 'btn sm', onclick: () => openBuildHelp(profile) }, icon('download'), 'بناء APK'),
        el('button', { class: 'btn sm ghost', onclick: () => downloadProfile(profile) }, icon('download'), 'ملف التعريف'))),
    el('div', { class: 'card col gap-10' },
      el('h2', {}, 'حسابات الإدارة المرتبطة'),
      admins.length ? admins.map(a => el('div', { class: 'row between small' }, el('span', { class: 'ltr' }, a.user_id), el('span', { class: 'chip outline' }, a.role === 'owner' ? 'المالك' : 'موظف'))) : el('div', { class: 'small muted' }, 'لا توجد حسابات مرتبطة'),
      el('div', { class: 'hint' }, 'لإضافة صاحب المتجر: أنشئ/اطلب منه إنشاء حساب بنفس البريد الذي أدخلته عند إنشاء المتجر، ثم سيظهر متجره تلقائياً عند تسجيله الدخول.')),
    el('div', { class: 'card col gap-10' },
      el('h2', {}, 'الهوية والألوان'),
      el('div', { class: 'row wrap gap-6' }, ...['primary', 'secondary', 'background', 'offer', 'primaryDark', 'backgroundDark'].map(k => el('span', { class: 'chip outline' }, el('span', { style: { width: '14px', height: '14px', borderRadius: '5px', background: profile.colors[k], border: '1px solid var(--border)' } }), k))),
      el('div', { class: 'small muted' }, `التوصيل: ${profile.delivery.fee} ${st.currency} · شحن مجاني من ${profile.delivery.freeThreshold} · الدفع عند الاستلام: ${profile.orders.allowCod ? 'مفعل' : 'موقوف'} · الدفع في المحل: ${profile.orders.allowPickup ? 'مفعل' : 'موقوف'}`)),
    el('div', { class: 'card col gap-10' },
      el('h2', {}, 'الأقسام'),
      el('div', { class: 'row wrap gap-6' }, ...(cats || []).map(c => el('span', { class: 'chip outline' }, c.name)))),
    el('div', { class: 'card col gap-10' },
      el('h2', {}, 'حالة المتجر'),
      el('label', { class: 'switch' }, activeIn, el('span', { class: 'track' }), el('span', { class: 'sw-label' }, 'المتجر نشط ويظهر في تطبيق العملاء')),
      el('div', { class: 'hint' }, 'إيقاف المتجر يخفي منتجاته عن العملاء فوراً دون حذف البيانات.'),
      el('div', { class: 'row' }, activeSave)));
});

// ============================================================ CREATE STORE
function openCreateStore() {
  const body = el('div', { class: 'col gap-14' });
  const err = el('div');
  const v = {
    name: el('input', { class: 'input', placeholder: 'مثال: فاشون هاوس' }),
    appName: el('input', { class: 'input', placeholder: 'Fashion House' }),
    slug: el('input', { class: 'input ltr', placeholder: 'fashion-house' }),
    ownerName: el('input', { class: 'input', placeholder: 'اسم صاحب المتجر' }),
    ownerEmail: el('input', { class: 'input ltr', type: 'email', placeholder: 'owner@example.com' }),
    tagline: el('input', { class: 'input', placeholder: 'أزياء عصرية بلمسة فاخرة' }),
    description: el('textarea', { class: 'input', placeholder: 'وصف المتجر الذي يظهر في التطبيق' }),
    phone: el('input', { class: 'input ltr', inputmode: 'tel', placeholder: '01xxxxxxxxx' }),
    whatsapp: el('input', { class: 'input ltr', inputmode: 'tel', placeholder: '201xxxxxxxxx' }),
    address: el('input', { class: 'input', placeholder: 'القاهرة، مصر' }),
    currency: el('input', { class: 'input', value: 'ج.م' }),
    fee: el('input', { class: 'input', type: 'number', value: '60', min: '0' }),
    freeThreshold: el('input', { class: 'input', type: 'number', value: '1500', min: '0' }),
    minTotal: el('input', { class: 'input', type: 'number', value: '0', min: '0' }),
    pickupAddress: el('input', { class: 'input', placeholder: 'عنوان الفرع للاستلام' }),
  };
  const appIdPreview = el('div', { class: 'code-block' }, applicationIdFor(''));
  v.slug.addEventListener('input', () => { const s = slugify(v.slug.value); if (v.slug.value !== s) v.slug.value = s; appIdPreview.textContent = applicationIdFor(s); });
  v.appName.addEventListener('input', () => { if (!v.slug.value) { v.slug.value = slugify(v.appName.value); appIdPreview.textContent = applicationIdFor(v.slug.value); } });
  const allowCod = el('input', { type: 'checkbox', checked: true });
  const allowPickup = el('input', { type: 'checkbox', checked: true });
  const colors = { ...DEFAULT_COLORS };
  const colorBox = el('div', { class: 'grid2' });
  const cl = [['primary', 'الأساسي'], ['secondary', 'الثانوي'], ['background', 'الخلفية'], ['offer', 'العروض'], ['primaryDark', 'أساسي داكن'], ['backgroundDark', 'خلفية داكنة']];
  Object.entries(colors).forEach(([k, val]) => {
    const inp = el('input', { type: 'color', value: val, 'aria-label': k });
    const code = el('span', { class: 'code' }, val);
    inp.addEventListener('input', () => { colors[k] = inp.value.toUpperCase(); code.textContent = colors[k]; });
    cl.find(x => x[0] === k);
    const label = { primary: 'الأساسي', secondary: 'الثانوي', background: 'الخلفية', offer: 'العروض', primaryDark: 'أساسي داكن', backgroundDark: 'خلفية داكنة' }[k];
    colorBox.appendChild(el('div', { class: 'swatch-row' }, inp, el('div', { class: 'grow' }, el('div', { class: 'small bold' }, label), code)));
  });
  // categories editor
  let cats = DEFAULT_CATS.map(c => ({ ...c }));
  const catsBox = el('div', { class: 'row wrap gap-6' });
  const catName = el('input', { class: 'input', placeholder: 'اسم القسم الجديد', style: { minHeight: '40px' } });
  const catIcon = el('select', { class: 'input', style: { minHeight: '40px', width: '120px' } }, ...ICONS.map(([k, l]) => el('option', { value: k }, l)));
  const renderCats = () => {
    clear(catsBox);
    cats.forEach((c, i) => catsBox.appendChild(el('span', { class: 'chip outline' }, c.name, el('button', { class: 'btn xs ghost', style: { minHeight: '22px', padding: '0 4px', border: 'none' }, onclick: () => { cats.splice(i, 1); renderCats(); } }, icon('close')))));
    if (!cats.length) catsBox.appendChild(el('span', { class: 'small muted' }, 'بدون أقسام — سيتم إنشاء الأقسام الافتراضية'));
  };
  renderCats();
  const addCat = () => {
    const n = catName.value.trim(); if (!n) return;
    if (cats.some(c => c.name === n)) { toast('القسم موجود بالفعل', 'warn'); return; }
    cats.push({ name: n, icon: catIcon.value }); catName.value = ''; renderCats();
  };
  catName.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCat(); } });

  body.append(err,
    el('h3', {}, 'بيانات النشاط والتطبيق'),
    el('div', { class: 'grid2' }, field('اسم النشاط *', v.name), field('اسم التطبيق *', v.appName)),
    field('المعرف المختصر (slug) *', v.slug, 'أحرف إنجليزية صغيرة وأرقام وشرطات — يُستخدم في اسم الحزمة ومسار البناء'),
    field('Application ID (يُولَّد تلقائياً)', appIdPreview),
    el('div', { class: 'grid2' }, field('اسم صاحب المتجر', v.ownerName), field('بريد صاحب المتجر المسجل *', v.ownerEmail, 'سيُربط حسابه بهذا المتجر عند تسجيل الدخول')),
    field('العبارة التعريفية', v.tagline),
    field('وصف المتجر', v.description),
    el('div', { class: 'grid2' }, field('هاتف المتجر', v.phone), field('واتساب', v.whatsapp)),
    el('div', { class: 'grid2' }, field('العنوان', v.address), field('العملة', v.currency)),
    el('div', { class: 'divider' }),
    el('h3', {}, 'ألوان الهوية'),
    colorBox,
    el('div', { class: 'divider' }),
    el('h3', {}, 'إعدادات التوصيل والطلبات'),
    el('div', { class: 'grid2' }, field('تكلفة التوصيل', v.fee), field('حد الشحن المجاني', v.freeThreshold)),
    field('الحد الأدنى للطلب', v.minTotal),
    el('label', { class: 'switch' }, allowCod, el('span', { class: 'track' }), el('span', { class: 'sw-label' }, 'الدفع عند الاستلام')),
    el('label', { class: 'switch' }, allowPickup, el('span', { class: 'track' }), el('span', { class: 'sw-label' }, 'الدفع في المحل (استلام من الفرع)')),
    field('عنوان الاستلام من المحل', v.pickupAddress),
    el('div', { class: 'divider' }),
    el('h3', {}, 'أقسام المتجر'),
    catsBox,
    el('div', { class: 'row', style: { gap: '6px' } }, catName, catIcon, el('button', { class: 'btn sm', onclick: addCat }, icon('plus')))
  );
  const createBtn = el('button', { class: 'btn', onclick: async () => {
    err.replaceChildren();
    ['name', 'appName', 'slug', 'ownerEmail'].forEach(k => setFieldError(v[k], ''));
    let bad = false;
    if (v.name.value.trim().length < 2) { setFieldError(v.name, 'اسم النشاط مطلوب'); bad = true; }
    if (v.appName.value.trim().length < 1) { setFieldError(v.appName, 'اسم التطبيق مطلوب'); bad = true; }
    const slug = v.slug.value.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug)) { setFieldError(v.slug, '2-41 حرفاً: أحرف إنجليزية صغيرة وأرقام وشرطات فقط'); bad = true; }
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v.ownerEmail.value.trim())) { setFieldError(v.ownerEmail, 'بريد إلكتروني غير صحيح'); bad = true; }
    if (bad) { err.appendChild(banner('error', 'يرجى تصحيح الحقول المميزة بالأحمر')); return; }
    createBtn.disabled = true; createBtn.innerHTML = ''; createBtn.append(el('span', { class: 'spinner' }), document.createTextNode(' جاري إنشاء المتجر…'));
    try {
      const payload = {
        slug, name: v.name.value.trim(), appName: v.appName.value.trim(), ownerName: v.ownerName.value.trim(),
        tagline: v.tagline.value.trim(), description: v.description.value.trim(),
        phone: v.phone.value.trim(), whatsapp: v.whatsapp.value.trim(), address: v.address.value.trim(),
        currency: v.currency.value.trim() || 'ج.م',
        colors, categories: cats,
        delivery: { fee: Number(v.fee.value) || 0, freeThreshold: Number(v.freeThreshold.value) || 0, governorates: [], note: 'التوصيل خلال 2-4 أيام عمل' },
        orders: { minTotal: Number(v.minTotal.value) || 0, allowCod: allowCod.checked, allowPickup: allowPickup.checked, pickupAddress: v.pickupAddress.value.trim() },
      };
      const res = await sb.rpc('provision_store', { p_store: payload, p_owner_email: v.ownerEmail.value.trim() });
      if (!res || !res.id) throw new Error('لم يتم تأكيد إنشاء المتجر من الخادم');
      m.close();
      toast('تم إنشاء المتجر بنجاح في قاعدة البيانات', 'ok');
      await loadContext();
      openStoreCreated(res, slug);
      location.hash = '#/platform';
      emit('store-updated');
    } catch (e) {
      err.appendChild(banner('error', e.message || 'تعذر إنشاء المتجر'));
      err.scrollIntoView({ behavior: 'smooth', block: 'center' });
      createBtn.disabled = false; createBtn.textContent = 'إنشاء المتجر';
    }
  } }, icon('check'), 'إنشاء المتجر');
  const m = openModal({ title: 'إنشاء متجر جديد', body, actions: [el('button', { class: 'btn ghost', onclick: () => m.close() }, 'إلغاء'), createBtn] });
}

function openStoreCreated(res, slug) {
  const profile = { slug, storeId: res.id, applicationId: applicationIdFor(slug) };
  const cmd = buildCommand(slug);
  const body = el('div', { class: 'col gap-14' },
    banner('ok', 'تم إنشاء المتجر وقاعدة بياناته وأقسامه وربط حساب صاحب المتجر ببريده.'),
    el('div', { class: 'card flat col gap-4' },
      el('div', { class: 'small muted' }, 'Store ID'), el('div', { class: 'ltr bold small' }, res.id),
      el('div', { class: 'small muted mt-8' }, 'المعرف المختصر'), el('div', { class: 'ltr bold' }, res.slug)),
    el('div', { class: 'steps' },
      el('div', { class: 'step-item' }, el('div', { class: 'step-num' }, '1'), el('div', {}, el('div', { class: 'bold small' }, 'صاحب المتجر يسجل الدخول الآن'), el('div', { class: 'small muted' }, 'من نفس اللوحة بحسابه ' + (res.owner_email || '') + ' — سيجد متجره تلقائياً ويستطيع إضافة المنتجات.'))),
      el('div', { class: 'step-item' }, el('div', { class: 'step-num' }, '2'), el('div', {}, el('div', { class: 'bold small' }, 'نزّل ملف تعريف المتجر لبناء APK'), el('div', { class: 'small muted' }, 'من تفاصيل المتجر → ملف التعريف، ثم شغّل:'), el('div', { class: 'code-block mt-8' }, cmd), el('button', { class: 'btn xs ghost mt-8', onclick: () => copyText(cmd) }, icon('copy'), 'نسخ الأمر')))),
      el('div', { class: 'step-item' }, el('div', { class: 'step-num' }, '3'), el('div', {}, el('div', { class: 'bold small' }, 'أي منتج يُضاف من لوحة صاحب المتجر يظهر فوراً'), el('div', { class: 'small muted' }, 'في تطبيق العملاء بدون إعادة بناء APK.'))));
  const m = openModal({ title: 'تم إنشاء المتجر', body, actions: [
    el('button', { class: 'btn ghost', onclick: () => m.close() }, 'إغلاق'),
    el('button', { class: 'btn', onclick: async (e) => {
      e.target.disabled = true;
      try {
        const st = (await sb.from('stores').select('*').eq('id', res.id).limit(1))[0];
        const stSettings = await sb.from('store_settings').select('*').eq('store_id', res.id).maybeSingle();
        const stCats = await sb.from('categories').select('name,icon,is_active').eq('store_id', res.id);
        if (st) downloadProfile(buildStoreProfile(st, stSettings || {}, stCats || [])); else toast('تعذر تحميل بيانات المتجر', 'err');
      } catch (ex) { toast(ex.message || 'تعذر تجهيز ملف التعريف', 'err'); }
      e.target.disabled = false;
    } }, icon('download'), 'تنزيل ملف التعريف'),
  ] });
}
