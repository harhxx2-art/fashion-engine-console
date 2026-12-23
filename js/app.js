import { el, icon, toast, banner, initials, statusChip, fmtDate, timeAgo, openModal, clear } from './util.js?v=7';
import * as sb from './sb.js?v=7';

// ---------- Global state ----------
export const state = {
  user: null,
  store: null,          // row from stores
  settings: null,       // row from store_settings
  adminRole: null,      // owner | staff
  isPlatformAdmin: false,
  categories: [],
  unreadCount: 0,
  newOrders: 0,
  recoveryMode: false,
  sidebarOpen: false,
  lastSeenNotifIds: new Set(),
};

const routes = [];
export function route(re, handler) { routes.push({ re, handler }); }
export function navigate(path, replace = false) {
  if (replace) location.replace('#' + path); else location.hash = '#' + path;
}
export function currentPath() { return (location.hash || '#/').replace(/^#/, '') || '/'; }

// ---------- App update event ----------
export function emit(name, detail) { window.dispatchEvent(new CustomEvent('fe:' + name, { detail })); }

// ---------- Bootstrap ----------
const root = document.getElementById('app');

async function boot() {
  // Supabase auth redirects (email confirmation / recovery) put tokens in the hash
  const hash = location.hash || '';
  if (/access_token=/.test(hash) && /type=/.test(hash)) {
    const p = new URLSearchParams(hash.slice(1));
    const access = p.get('access_token'), refresh = p.get('refresh_token');
    const type = p.get('type');
    if (access) {
      localStorage.setItem('fe_console_session', JSON.stringify({ access_token: access, refresh_token: refresh || '' }));
      history.replaceState(null, '', location.pathname + location.search + '#/');
      location.reload();
      return;
    }
    if (type === 'recovery') { state.recoveryMode = true; }
  }
  if (!sb.isConfigured()) return renderAuthScreen('setup');
  let user = sb.currentUser();
  if (sb.getSession() && !user) {
    // session restored without user object — refresh to obtain one
    try { await sb.request('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: sb.getSession().refresh_token }, auth: false }); } catch {}
  }
  if (!sb.getSession()) return renderAuthScreen('login');
  state.user = sb.currentUser();
  try {
    await loadContext();
  } catch (e) {
    renderFatal(sb.describeError(e));
    return;
  }
  if (!state.store && !state.isPlatformAdmin) return renderAuthScreen('nostore');
  renderShell();
  window.addEventListener('hashchange', renderRoute);
  renderRoute();
  startPolling();
}

async function fillStoreDetails(st) {
  const s = await sb.from('store_settings').select('*').eq('store_id', st.id).maybeSingle();
  state.settings = s || {};
  const cats = await sb.from('categories').select('*').eq('store_id', st.id).order('sort_order', { ascending: true });
  state.categories = Array.isArray(cats) ? cats : [];
}

export async function loadContext() {
  const user = sb.currentUser();
  state.user = user;
  const uid = user && user.id;
  if (!uid) return;
  state.isPlatformAdmin = false;
  try {
    const pa = await sb.from('platform_admins').select('user_id').eq('user_id', uid).maybeSingle();
    state.isPlatformAdmin = !!pa;
  } catch {}
  state.store = null; state.settings = null; state.adminRole = null;
  const memberships = await sb.from('store_admins').select('store_id,role,stores(*)').eq('user_id', uid).limit(1);
  if (Array.isArray(memberships) && memberships.length) {
    const m = memberships[0];
    const st = Array.isArray(m.stores) ? m.stores[0] : m.stores;
    if (st) {
      state.store = st;
      state.adminRole = m.role;
      await fillStoreDetails(st);
      return;
    }
  }
  // Platform admin without an owner membership: open the first store so the
  // products/orders pages work directly (RLS already allows platform admins).
  if (state.isPlatformAdmin) {
    try {
      const rows = await sb.from('stores').select('*').order('created_at', { ascending: true }).limit(1);
      const st = Array.isArray(rows) ? rows[0] : null;
      if (st) {
        state.store = st;
        state.adminRole = 'owner';
        await fillStoreDetails(st);
      }
    } catch {}
  }
}

export async function reloadCategories() {
  if (!state.store) return;
  const cats = await sb.from('categories').select('*').eq('store_id', state.store.id).order('sort_order', { ascending: true });
  state.categories = Array.isArray(cats) ? cats : [];
}
export async function reloadSettings() {
  if (!state.store) return;
  const s = await sb.from('store_settings').select('*').eq('store_id', state.store.id).maybeSingle();
  state.settings = s || {};
}
export function currency() { return state.settings?.currency || state.store?.currency || 'ج.م'; }
export function lowStockThreshold() { return Number(state.settings?.low_stock_threshold ?? 5); }

// ---------- Auth screens (setup / login / signup / nostore) ----------
function renderFatal(message) {
  clear(root).appendChild(el('div', { class: 'auth-wrap' },
    el('div', { class: 'auth-card center' },
      el('div', { class: 'auth-brand' }, el('div', { class: 'mark' }, 'F'), el('h1', {}, 'تعذر فتح لوحة التحكم')),
      banner('error', message),
      el('button', { class: 'btn block mt-16', onclick: () => location.reload() }, 'إعادة المحاولة'),
      el('button', { class: 'btn ghost block mt-12', onclick: async () => { await sb.signOut(); location.hash = ''; location.reload(); } }, 'تسجيل الخروج والعودة')))
  );
}


// Password field with a show/hide (eye) toggle, so the user can verify what
// was typed or autofilled by the phone keyboard / password manager.
function passwordField(input) {
  const btn = el('button', { type: 'button', class: 'pass-toggle', 'aria-label': 'إظهار كلمة المرور', title: 'إظهار كلمة المرور', onclick: () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    clear(btn).appendChild(icon(show ? 'eyeOff' : 'eye'));
    btn.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
    btn.title = show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور';
  } }, icon('eye'));
  return el('div', { class: 'pass-wrap' }, input, btn);
}

let authMode = 'login';
function renderAuthScreen(mode = 'login') {
  authMode = mode;
  clear(root);
  const isSetup = mode === 'setup' || !sb.isConfigured();
  const card = el('div', { class: 'auth-card fade-in' });
  const brand = el('div', { class: 'auth-brand' },
    el('div', { class: 'mark' }, 'F'),
    el('h1', {}, 'فاشون بيزنس'),
    el('p', {}, isSetup ? 'اربط لوحة التحكم بمشروع Supabase الخاص بمتجرك' : mode === 'nostore' ? 'حسابك غير مرتبط بمتجر بعد' : 'لوحة تحكم المتجر — إدارة المنتجات والطلبات')
  );
  card.appendChild(brand);

  if (isSetup) {
    const url = el('input', { class: 'input ltr', placeholder: 'https://xxxxx.supabase.co', value: sb.getConfig().url || '', autocomplete: 'url', inputmode: 'url' });
    const key = el('textarea', { class: 'input ltr', placeholder: 'anon public key', rows: 3, value: sb.getConfig().anonKey || '', style: { fontSize: '12px', minHeight: '76px' } });
    const err = el('div');
    const submit = el('button', { class: 'btn block', onclick: async () => {
      err.replaceChildren();
      const u = url.value.trim(), k = key.value.trim();
      if (!/^https?:\/\/.+/i.test(u)) return err.appendChild(banner('error', 'أدخل رابط مشروع Supabase بشكل صحيح (يبدأ بـ https://)'));
      if (k.length < 20) return err.appendChild(banner('error', 'أدخل المفتاح العام (sb_publishable_... أو anon key) من إعدادات المشروع (Settings → API)'));
      submit.disabled = true; submit.textContent = 'جاري فحص الاتصال…';
      try {
        sb.setConfig(u, k);
        const check = await sb.checkConnection();
        if (!check.ok) {
          err.appendChild(banner('error', 'تعذر الاتصال بمشروع Supabase: ' + sb.describeError({ name: 'ApiError', message: check.error || 'فشل الاتصال', status: check.status || 0 })));
          submit.disabled = false; submit.textContent = 'حفظ والاتصال';
          return;
        }
        err.appendChild(banner('ok', 'تم الاتصال بمشروع Supabase بنجاح ✓'));
        setTimeout(() => location.reload(), 400);
      } catch (e) { err.appendChild(banner('error', sb.describeError(e))); submit.disabled = false; submit.textContent = 'حفظ والاتصال'; }
    } }, 'حفظ والاتصال');
    card.appendChild(el('div', { class: 'col gap-14' },
      el('div', { class: 'field' }, el('label', {}, 'رابط مشروع Supabase (Project URL)'), url),
      el('div', { class: 'field' }, el('label', {}, 'المفتاح العام (anon public key)'), key, el('div', { class: 'hint' }, 'تجدها في Supabase: Project Settings → API. لا تستخدم service_role key هنا أبداً.')),
      err, submit,
      el('div', { class: 'banner info' }, icon('info'), el('div', {}, 'قبل أول استخدام نفّذ ملفات SQL الموجودة في مجلد supabase/migrations داخل SQL Editor في مشروع Supabase. هذه الإعدادات تُحفظ في هذا المتصفح فقط.'))
    ));
    root.appendChild(el('div', { class: 'auth-wrap' }, card));
    return;
  }

  if (mode === 'nostore') {
    const u = state.user || {};
    const email = u.email || '';
    const wrap = el('div', { class: 'col gap-14' });
    wrap.appendChild(banner('warn', 'لم نجد متجراً مرتبطاً بحسابك. إن كنت صاحب متجر جديد فاطلب من مدير المنظومة إنشاء متجرك وربطه ببريدك: ' + email));
    if (!state.isPlatformAdmin) {
      wrap.appendChild(el('button', { class: 'btn gold block', onclick: async (e) => {
        e.target.disabled = true;
        try {
          const r = await sb.rpc('bootstrap_platform_admin');
          if (r && r.admin) { toast('تم تفعيل حسابك كمدير للمنظومة', 'ok'); await loadContext(); if (state.isPlatformAdmin) { renderAuthScreen('nostore'); } }
        } catch (err) { toast(sb.describeError(err), 'err'); e.target.disabled = false; }
      } }, 'تهيئة المنظومة: اجعل حسابي مدير المنظومة'));
      wrap.appendChild(el('div', { class: 'hint center' }, 'متاح فقط لأول حساب يُنشئ المنظومة، وبعدها يمكنك إنشاء المتاجر وربط أصحابها.'));
    }
    if (state.isPlatformAdmin) {
      wrap.appendChild(el('div', { class: 'banner ok' }, icon('check'), el('div', {}, 'حسابك مدير للمنظومة. يمكنك إنشاء المتاجر وربطها.')));
      wrap.appendChild(el('button', { class: 'btn block', onclick: () => { state.store = state.store || null; renderShell(); window.addEventListener('hashchange', renderRoute); navigate('/platform'); renderRoute(); } }, 'فتح إدارة المنظومة'));
    }
    wrap.appendChild(el('button', { class: 'btn ghost block', onclick: async () => { await sb.signOut(); location.hash = ''; location.reload(); } }, 'تسجيل الخروج'));
    card.appendChild(wrap);
    root.appendChild(el('div', { class: 'auth-wrap' }, card));
    return;
  }

  // login / signup
  let tab = mode === 'signup' ? 'signup' : 'login';
  const tabs = el('div', { class: 'auth-tabs' });
  const form = el('div');
  const renderForm = () => {
    clear(tabs);
    [['login', 'تسجيل الدخول'], ['signup', 'إنشاء حساب']].forEach(([k, label]) => tabs.appendChild(el('button', { class: tab === k ? 'active' : '', onclick: () => { tab = k; renderForm(); } }, label)));
    clear(form);
    if (tab === 'login') {
      const email = el('input', { class: 'input ltr', type: 'email', placeholder: 'owner@example.com', autocomplete: 'email', inputmode: 'email' });
      const pass = el('input', { class: 'input ltr', type: 'password', placeholder: '••••••••', autocomplete: 'current-password' });
      const err = el('div');
      const btn = el('button', { class: 'btn block', type: 'submit' }, 'دخول');
      const f = el('form', { class: 'col gap-14', onsubmit: async (e) => {
        e.preventDefault(); err.replaceChildren();
        if (!email.value.trim()) return err.appendChild(banner('error', 'يرجى إدخال البريد الإلكتروني'));
        if (!pass.value) return err.appendChild(banner('error', 'يرجى إدخال كلمة المرور'));
        btn.disabled = true; btn.textContent = 'جاري الدخول…';
        try {
          await sb.signIn(email.value, pass.value);
          await bootFresh();
        } catch (ex) {
          err.appendChild(banner('error', 'تعذر تسجيل الدخول — ' + sb.describeError(ex)));
          err.appendChild(el('div', { class: 'tiny muted', style: { marginTop: '6px' } }, 'البريد المُرسل: ' + email.value.trim() + ' · طول كلمة المرور: ' + pass.value.length + ' حرف'));
          btn.disabled = false; btn.textContent = 'دخول';
        }
      } },
        el('div', { class: 'field' }, el('label', {}, 'البريد الإلكتروني'), email),
        el('div', { class: 'field' }, el('label', {}, 'كلمة المرور'), passwordField(pass)),
        err, btn);
      form.appendChild(f);
      form.appendChild(el('div', { class: 'auth-foot' }, 'نسيت كلمة المرور؟ ', el('button', { class: 'link', type: 'button', onclick: () => renderAuthScreen('forgot') }, 'استعادة كلمة المرور')));
    } else {
      const name = el('input', { class: 'input', placeholder: 'الاسم الكامل' });
      const phone = el('input', { class: 'input ltr', placeholder: '01xxxxxxxxx', inputmode: 'tel' });
      const email = el('input', { class: 'input ltr', type: 'email', placeholder: 'owner@example.com', autocomplete: 'email', inputmode: 'email' });
      const pass = el('input', { class: 'input ltr', type: 'password', placeholder: '6 أحرف على الأقل', autocomplete: 'new-password' });
      const err = el('div');
      const btn = el('button', { class: 'btn block', type: 'submit' }, 'إنشاء الحساب');
      const f = el('form', { class: 'col gap-14', onsubmit: async (e) => {
        e.preventDefault(); err.replaceChildren();
        if (name.value.trim().length < 3) return err.appendChild(banner('error', 'يرجى إدخال الاسم'));
        if (!/^01[0125][0-9]{8}$/.test(phone.value.trim())) return err.appendChild(banner('error', 'رقم هاتف مصري غير صحيح (مثال: 01012345678)'));
        if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email.value.trim())) return err.appendChild(banner('error', 'يرجى إدخال بريد إلكتروني صحيح'));
        if (pass.value.length < 6) return err.appendChild(banner('error', 'كلمة المرور يجب أن تكون 6 أحرف على الأقل'));
        btn.disabled = true; btn.textContent = 'جاري إنشاء الحساب…';
        try {
          const r = await sb.signUp(email.value, pass.value, { full_name: name.value.trim(), phone: phone.value.trim() });
          if (r.needsConfirm) {
            clear(form).appendChild(el('div', { class: 'col gap-14' },
              banner('ok', 'تم إنشاء الحساب. افتح الرسالة المرسلة إلى بريدك لتأكيد الحساب، ثم سجّل الدخول.'),
              el('button', { class: 'btn block', onclick: () => renderAuthScreen('login') }, 'الذهاب لتسجيل الدخول')));
          } else { await bootFresh(); }
        } catch (ex) { err.appendChild(banner('error', 'تعذر إنشاء الحساب — ' + sb.describeError(ex))); btn.disabled = false; btn.textContent = 'إنشاء الحساب'; }
      } },
        el('div', { class: 'field' }, el('label', {}, 'الاسم الكامل'), name),
        el('div', { class: 'field' }, el('label', {}, 'رقم الهاتف'), phone),
        el('div', { class: 'field' }, el('label', {}, 'البريد الإلكتروني (هو اسم الدخول)'), email),
        el('div', { class: 'field' }, el('label', {}, 'كلمة المرور'), passwordField(pass), el('div', { class: 'hint' }, 'لا تشارك كلمة المرور مع أحد. يتم تشفيرها في Supabase ولا تُخزَّن كنص داخل التطبيق.')),
        err, btn);
      form.appendChild(f);
      form.appendChild(el('div', { class: 'auth-foot' }, 'لديك حساب بالفعل؟ ', el('button', { class: 'link', type: 'button', onclick: () => { tab = 'login'; renderForm(); } }, 'تسجيل الدخول')));
    }
  };
  if (mode === 'forgot') {
    const email = el('input', { class: 'input ltr', type: 'email', placeholder: 'owner@example.com' });
    const err = el('div');
    const btn = el('button', { class: 'btn block' }, 'إرسال رابط الاستعادة');
    btn.addEventListener('click', async () => {
      err.replaceChildren();
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email.value.trim())) return err.appendChild(banner('error', 'يرجى إدخال بريد إلكتروني صحيح'));
      btn.disabled = true;
      try { await sb.resetPassword(email.value); err.appendChild(banner('ok', 'إذا كان البريد مسجلاً فستصلك رسالة بها رابط لإعادة تعيين كلمة المرور.')); }
      catch (ex) { err.appendChild(banner('error', sb.describeError(ex))); }
      btn.disabled = false;
    });
    card.appendChild(el('div', { class: 'col gap-14' },
      el('div', { class: 'field' }, el('label', {}, 'البريد الإلكتروني'), email), err, btn,
      el('button', { class: 'btn ghost block', onclick: () => renderAuthScreen('login') }, 'العودة لتسجيل الدخول')));
  } else {
    card.appendChild(tabs);
    card.appendChild(form);
    renderForm();
  }
  const foot = el('div', { class: 'auth-foot' },
    el('button', { class: 'link', onclick: () => renderAuthScreen('setup') }, 'إعدادات الاتصال بـ Supabase'),
    el('div', { class: 'tiny muted', style: { marginTop: '8px' } }, 'إصدار اللوحة v7 · ' + (sb.getConfig().url || 'لم يُضبط الاتصال')));
  card.appendChild(foot);
  root.appendChild(el('div', { class: 'auth-wrap' }, card));
}

async function bootFresh() {
  state.user = sb.currentUser();
  await loadContext();
  if (!state.store && !state.isPlatformAdmin) { renderAuthScreen('nostore'); return; }
  location.hash = '#/';
  clear(root);
  renderShell();
  window.addEventListener('hashchange', renderRoute);
  renderRoute();
  startPolling();
}

// ---------- Shell ----------
const NAV = [
  { path: '/', label: 'الرئيسية', icon: 'home', key: 'dashboard' },
  { path: '/products', label: 'المنتجات', icon: 'box', key: 'products' },
  { path: '/orders', label: 'الطلبات', icon: 'orders', key: 'orders' },
  { path: '/categories', label: 'الأقسام', icon: 'layers', key: 'categories' },
  { path: '/stock', label: 'المخزون', icon: 'chart', key: 'stock' },
  { path: '/marketing/coupons', label: 'العروض والبانرات', icon: 'tag', key: 'marketing' },
  { path: '/customers', label: 'العملاء', icon: 'users', key: 'customers' },
  { path: '/settings', label: 'إعدادات المتجر', icon: 'settings', key: 'settings' },
];
const BOTTOM_NAV = [
  { path: '/', label: 'الرئيسية', icon: 'home' },
  { path: '/products', label: 'المنتجات', icon: 'box' },
  { path: '/orders', label: 'الطلبات', icon: 'orders' },
  { path: '/customers', label: 'العملاء', icon: 'users' },
  { path: '__more', label: 'المزيد', icon: 'menu' },
];

let shellBuilt = false;
function renderShell() {
  clear(root);
  const store = state.store;
  const storeName = store ? (store.app_name || store.name) : 'إدارة المنظومة';
  const logoPath = store && store.logo_url ? store.logo_url : '';
  const mark = el('div', { class: 'mark' }, logoPath ? el('img', { src: logoPath, alt: '' }) : (storeName || 'F').trim()[0].toUpperCase());
  const sidebar = el('aside', { class: 'sidebar', id: 'sidebar' });
  const brand = el('div', { class: 'brand' }, mark,
    el('div', { class: 'grow' }, el('div', { class: 'name ellipsis' }, storeName), el('div', { class: 'sub' }, state.isPlatformAdmin ? (store ? 'مدير المنظومة · ' + (store.slug || '') : 'مدير المنظومة') : (state.adminRole === 'owner' ? 'صاحب المتجر' : 'فريق المتجر'))));
  sidebar.appendChild(brand);

  NAV.forEach(n => {
    if (!store && n.key !== 'dashboard') return;
    const a = el('a', { class: 'nav-item', href: '#' + n.path, dataset: { key: n.key } }, icon(n.icon), el('span', {}, n.label));
    if (n.key === 'orders') a.appendChild(el('span', { class: 'count hidden', id: 'nav-orders-count' }, '0'));
    sidebar.appendChild(a);
  });
  if (state.isPlatformAdmin) {
    sidebar.appendChild(el('a', { class: 'nav-item', href: '#/platform', dataset: { key: 'platform' } }, icon('sparkles'), el('span', {}, 'المنظومة — المتاجر')));
  }
  sidebar.appendChild(el('div', { class: 'spacer' }));
  const user = state.user || {};
  const displayName = user.user_metadata?.full_name || user.email || '';
  sidebar.appendChild(el('div', { class: 'who' },
    el('div', { class: 'avatar' }, initials(displayName)),
    el('div', { class: 'grow' }, el('div', { class: 'bold small ellipsis' }, displayName), el('div', { class: 'tiny muted ellipsis ltr' }, user.email || '')),
    el('button', { class: 'btn icon sm ghost', title: 'تسجيل الخروج', onclick: doLogout }, icon('logout'))));

  const topbar = el('header', { class: 'topbar', id: 'topbar' });
  const content = el('main', { class: 'content', id: 'view' });
  const bottomNav = el('nav', { class: 'bottom-nav', id: 'bottom-nav' });
  BOTTOM_NAV.forEach(n => {
    const b = el('button', { dataset: { path: n.path }, onclick: () => {
      if (n.path === '__more') { toggleSidebar(true); return; }
      navigate(n.path);
    } }, icon(n.icon), el('span', {}, n.label));
    if (n.path === '/orders') b.appendChild(el('span', { class: 'count hidden', id: 'bottom-orders-count' }, '0'));
    bottomNav.appendChild(b);
  });
  const scrim = el('div', { class: 'scrim hidden', id: 'scrim', onclick: () => toggleSidebar(false) });
  const main = el('div', { class: 'main' }, topbar, content);
  const shell = el('div', { class: 'shell' }, sidebar, main, bottomNav, scrim);
  root.appendChild(shell);
  shellBuilt = true;

  // scroll shadow on topbar
  content.addEventListener('scroll', () => topbar.classList.toggle('scrolled', content.scrollTop > 4));
  window.addEventListener('scroll', () => topbar.classList.toggle('scrolled', window.scrollY > 4));
  window.fetchContentScroll = () => 0;
}

function toggleSidebar(open) {
  state.sidebarOpen = open;
  document.getElementById('sidebar')?.classList.toggle('open', open);
  document.getElementById('scrim')?.classList.toggle('hidden', !open);
  document.querySelectorAll('.sidebar .nav-item').forEach(a => a.addEventListener('click', () => toggleSidebar(false), { once: true }));
}

function setTopbar(title, sub, opts = {}) {
  const topbar = document.getElementById('topbar');
  if (!topbar) return;
  clear(topbar);
  if (opts.back) {
    topbar.appendChild(el('button', { class: 'back-btn', 'aria-label': 'رجوع', onclick: () => opts.back() }, icon('back')));
  } else {
    topbar.appendChild(el('button', { class: 'icon-btn menu-btn', 'aria-label': 'القائمة', onclick: () => toggleSidebar(true) }, icon('menu')));
  }
  topbar.appendChild(el('div', { class: 'grow' }, el('h1', { class: 'ellipsis' }, title), sub ? el('div', { class: 'sub ellipsis' }, sub) : null));
  const actions = el('div', { class: 'topbar-actions' });
  if (state.store && !opts.back) {
    const bell = el('button', { class: 'icon-btn', 'aria-label': 'الإشعارات', onclick: openNotifications }, icon('bell'));
    if (state.unreadCount > 0) bell.appendChild(el('span', { class: 'dot' }));
    actions.appendChild(bell);
  }
  (opts.actions || []).forEach(a => actions.appendChild(a));
  topbar.appendChild(actions);
}

export function setView(node) {
  const view = document.getElementById('view');
  if (!view) return;
  clear(view);
  view.appendChild(node);
  window.scrollTo(0, 0);
  document.getElementById('view').scrollTop = 0;
}

async function doLogout() {
  stopPolling();
  await sb.signOut();
  state.user = null; state.store = null; state.settings = null; state.isPlatformAdmin = false;
  location.hash = '';
  location.reload();
}

// ---------- Router ----------
let currentRouteKey = '';
let renderToken = 0;
async function renderRoute() {
  if (!shellBuilt) return;
  if (!state.store && !state.isPlatformAdmin) { renderAuthScreen('nostore'); return; }
  const path = currentPath();
  const token = ++renderToken;
  let matched = null;
  for (const r of routes) { const m = path.match(r.re); if (m) { matched = { handler: r.handler, params: m.slice(1).map(decodeURIComponent) }; break; } }
  // nav active states
  document.querySelectorAll('.sidebar .nav-item').forEach(a => a.classList.toggle('active', path === '/' + (a.dataset.key === 'dashboard' ? '' : a.dataset.key === 'marketing' ? 'marketing/coupons' : a.dataset.key) || (a.dataset.key === 'products' && path.startsWith('/products')) || (a.dataset.key === 'orders' && path.startsWith('/orders')) || (a.dataset.key === 'settings' && path.startsWith('/settings')) || (a.dataset.key === 'marketing' && path.startsWith('/marketing'))));
  document.querySelectorAll('.bottom-nav button').forEach(b => {
    const p = b.dataset.path;
    b.classList.toggle('active', p === path || (p === '/products' && path.startsWith('/products')) || (p === '/orders' && path.startsWith('/orders')) || (p === '/customers' && path.startsWith('/customers')));
  });
  toggleSidebar(false);
  const view = document.getElementById('view');
  if (!matched) { setTopbar('صفحة غير موجودة', ''); clear(view).appendChild(el('div', { class: 'empty' }, el('div', { class: 'empty-icon' }, icon('info')), el('h3', {}, 'الصفحة غير موجودة'), el('button', { class: 'btn soft', onclick: () => navigate('/') }, 'العودة للرئيسية'))); return; }
  currentRouteKey = path;
  try {
    const node = await matched.handler({ path, params: matched.params });
    if (token !== renderToken) return; // stale
    if (node) setView(node);
  } catch (e) {
    if (token !== renderToken) return;
    if (e && e.status === 401) { toast('انتهت صلاحية الجلسة، سجّل الدخول مرة أخرى', 'err'); doLogout(); return; }
    clear(view).appendChild(el('div', { class: 'card' },
      banner('error', sb.describeError(e)),
      el('button', { class: 'btn soft mt-12', onclick: () => renderRoute() }, 'إعادة المحاولة')));
  }
}

// ---------- Notifications polling (real DB rows written by create_order / status trigger) ----------
let pollTimer = null;
function startPolling() {
  stopPolling();
  if (!state.store) return;
  pollOnce();
  pollTimer = setInterval(pollOnce, 15000);
}
function stopPolling() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
async function pollOnce() {
  if (!state.store || !document.visibilityState || document.visibilityState === 'hidden') return;
  try {
    const rows = await sb.from('notifications')
      .select('id,title,body,order_id,is_read,created_at')
      .eq('store_id', state.store.id).eq('audience', 'store').order('created_at', { ascending: false }).limit(25);
    if (!Array.isArray(rows)) return;
    const unread = rows.filter(r => !r.is_read);
    state.unreadCount = unread.length;
    const firstRun = state.lastSeenNotifIds.size === 0;
    for (const n of rows) {
      if (!state.lastSeenNotifIds.has(n.id)) {
        state.lastSeenNotifIds.add(n.id);
        if (!firstRun) {
          toast(n.title, 'ok');
          try {
            if ('Notification' in window && Notification.permission === 'granted') new Notification(n.title, { body: n.body || '', icon: './assets/fonts/../icon.png' });
          } catch {}
          emit('notifications');
        }
      }
    }
    // new orders badge count
    try {
      const cnt = await sb.from('orders').select('id', { count: 'exact', head: true }).eq('store_id', state.store.id).eq('status', 'NEW');
      state.newOrders = Array.isArray(cnt) ? cnt.length : 0;
    } catch {}
    updateBadges();
    if (!firstRun) emit('orders-changed');
  } catch {}
}
export function updateBadges() {
  const showOrders = state.newOrders > 0;
  ['nav-orders-count', 'bottom-orders-count'].forEach(id => {
    const n = document.getElementById(id);
    if (!n) return;
    n.textContent = state.newOrders > 99 ? '99+' : String(state.newOrders);
    n.classList.toggle('hidden', !showOrders);
  });
}
export async function refreshBadges() { await pollOnce(); }

async function openNotifications() {
  const body = el('div', { class: 'col gap-14' });
  const m = openModal({ title: 'إشعارات المتجر', body, actions: [
    el('button', { class: 'btn ghost', onclick: async () => {
      try { await sb.from('notifications').update({ is_read: true }).eq('store_id', state.store.id).eq('audience', 'store').eq('is_read', false); toast('تم تعليم الكل كمقروء', 'ok'); m.close(); state.unreadCount = 0; setTopbarRefreshBell(); }
      catch (e) { toast(e.message, 'err'); }
    } }, 'تعليم الكل كمقروء'),
  ] });
  body.appendChild(el('div', { class: 'skeleton', style: { height: '70px' } }));
  if ('Notification' in window && Notification.permission === 'default') {
    body.appendChild(el('button', { class: 'btn soft sm', onclick: async () => { try { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'سيتم تنبيهك عند وصول طلب جديد' : 'لم يتم السماح بالإشعارات', p === 'granted' ? 'ok' : 'warn'); } catch {} } }, icon('bell'), 'تفعيل إشعارات المتصفح'));
  }
  try {
    const rows = await sb.from('notifications').select('id,title,body,order_id,is_read,created_at')
      .eq('store_id', state.store.id).eq('audience', 'store').order('created_at', { ascending: false }).limit(30);
    clear(body);
    if (!rows.length) { body.appendChild(el('div', { class: 'empty' }, el('div', { class: 'empty-icon' }, icon('bell')), el('h3', {}, 'لا توجد إشعارات بعد'), el('p', { class: 'small' }, 'سيصلك إشعار هنا عند وصول طلب جديد.'))); return; }
    rows.forEach(n => {
      body.appendChild(el('button', { class: 'card flat', style: { textAlign: 'right', borderColor: n.is_read ? 'var(--border)' : 'var(--gold)', width: '100%' }, onclick: () => { m.close(); if (n.order_id) navigate('/orders/' + n.order_id); } },
        el('div', { class: 'row between' }, el('div', { class: 'bold small' }, n.title), el('span', { class: 'tiny muted' }, timeAgo(n.created_at))),
        el('div', { class: 'small muted mt-8' }, n.body)));
    });
    // mark visible as read
    const unreadIds = rows.filter(r => !r.is_read).map(r => r.id);
    if (unreadIds.length) { try { await sb.from('notifications').update({ is_read: true }).in('id', unreadIds); state.unreadCount = 0; } catch {} }
  } catch (e) { clear(body).appendChild(banner('error', sb.describeError(e))); }
}
function setTopbarRefreshBell() {
  const bell = document.querySelector('.topbar .icon-btn[aria-label="الإشعارات"]');
  if (bell) bell.querySelector('.dot')?.remove();
}

// Polling-driven shell badges; re-render when store settings change
window.addEventListener('fe:store-updated', async () => { await loadContext(); renderShell(); renderRoute(); });

// ---------- Register routes (views) ----------
import('./views/auth.js?v=7').then(() => import('./views/dashboard.js?v=7')).then(() => import('./views/products.js?v=7'))
  .then(() => import('./views/orders.js?v=7')).then(() => import('./views/admin.js?v=7')).then(() => import('./views/marketing.js?v=7'))
  .then(() => import('./views/customers.js?v=7')).then(() => import('./views/settings.js?v=7')).then(() => import('./views/platform.js?v=7'))
  .then(() => { boot(); })
  .catch(e => { console.error(e); renderFatal('تعذر تحميل واجهة اللوحة: ' + (e.message || e)); });

export { sb, setTopbar, doLogout, openNotifications, renderAuthScreen };
