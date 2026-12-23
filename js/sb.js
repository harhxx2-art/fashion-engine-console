// Lightweight Supabase REST client (Auth + PostgREST + Storage) — no SDK dependency.
const LS_CONFIG = 'fe_console_config';
const LS_SESSION = 'fe_console_session';

export class ApiError extends Error {
  constructor(message, status = 0, code = '', detail = '') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

// Full technical description shown in error boxes: translated message +
// original browser/server error + HTTP status, so failures are never hidden.
export function describeError(e) {
  if (!e) return 'خطأ غير معروف';
  if (e instanceof ApiError) {
    const meta = [];
    if (e.detail) meta.push(e.detail);
    meta.push('status ' + (e.status ?? 0));
    if (e.code && !String(e.detail || '').includes(e.code)) meta.push(e.code);
    return e.message + ' — ' + meta.join(' · ');
  }
  return (e.name || 'Error') + ': ' + (e.message || String(e));
}

function readConfig() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(LS_CONFIG) || '{}'); } catch {}
  const injected = (typeof window !== 'undefined' && window.FASHION_CONFIG) || {};
  // The build-time config.js is authoritative (pinned URL + publishable key),
  // so a stale value in browser storage can never override the deployed project.
  return {
    url: String(injected.supabaseUrl || saved.url || '').trim().replace(/\/+$/, ''),
    anonKey: String(injected.supabaseAnonKey || saved.anonKey || '').trim(),
  };
}

let config = readConfig();
export function getConfig() { return { ...config }; }
export function setConfig(url, anonKey) {
  config = { url: String(url || '').trim().replace(/\/+$/, ''), anonKey: String(anonKey || '').trim() };
  localStorage.setItem(LS_CONFIG, JSON.stringify(config));
  refreshConfigFromProject();
}
export function clearConfig() { config = { url: '', anonKey: '' }; localStorage.removeItem(LS_CONFIG); }
export function isConfigured() { return !!(config.url && config.anonKey); }

let session = null;
try { session = JSON.parse(localStorage.getItem(LS_SESSION) || 'null'); } catch { session = null; }
let refreshing = null;

export function getSession() { return session; }
export function currentUser() { return session ? session.user : null; }
export function currentAccessToken() { return session && session.access_token ? session.access_token : ''; }
function saveSession(s) {
  session = s;
  if (s) localStorage.setItem(LS_SESSION, JSON.stringify(s)); else localStorage.removeItem(LS_SESSION);
}
export function clearSession() { saveSession(null); }

// The publishable/anon key only travels in the `apikey` header. The
// Authorization header carries a signed-in user's JWT and is omitted otherwise.
export function authHeaders() {
  const h = { apikey: config.anonKey };
  if (session && session.access_token) h.Authorization = `Bearer ${session.access_token}`;
  return h;
}

function translateAuthError(data, status) {
  const code = (data && (data.error_code || data.code || data.error)) || '';
  const raw = (data && (data.msg || data.message || data.error_description || data.error)) || '';
  const map = {
    invalid_credentials: 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
    user_already_exists: 'هذا البريد الإلكتروني مسجل بالفعل',
    email_exists: 'هذا البريد الإلكتروني مسجل بالفعل',
    email_not_confirmed: 'يرجى تأكيد بريدك الإلكتروني من الرسالة المرسلة إليك أولاً',
    weak_password: 'كلمة المرور ضعيفة، يجب أن تكون 6 أحرف على الأقل',
    over_email_send_rate_limit: 'تم إرسال رسائل كثيرة، يرجى المحاولة بعد قليل',
    over_request_rate_limit: 'محاولات كثيرة، يرجى المحاولة بعد قليل',
    user_not_found: 'لا يوجد حساب بهذا البريد الإلكتروني',
    validation_failed: 'بيانات غير صالحة، تحقق من البريد وكلمة المرور',
    otp_expired: 'انتهت صلاحية الرابط، اطلب رابطاً جديداً',
  };
  if (map[code]) return map[code];
  if (/Invalid login credentials/i.test(raw)) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
  if (/Email not confirmed/i.test(raw)) return 'يرجى تأكيد بريدك الإلكتروني أولاً';
  if (/User already registered/i.test(raw)) return 'هذا البريد الإلكتروني مسجل بالفعل';
  if (/Password should be/i.test(raw)) return 'كلمة المرور يجب أن تكون 6 أحرف على الأقل';
  if (/Invalid API key/i.test(raw)) return 'مفتاح Supabase (anon key) غير صحيح';
  if (/No API key found/i.test(raw)) return 'لم يُرسل المفتاح العام — تحقق من إعدادات الاتصال (config.js)';
  if (/Failed to fetch|NetworkError|Load failed/i.test(raw)) return 'تعذر الاتصال بالخادم، تحقق من رابط Supabase واتصال الإنترنت';
  return raw || `فشل الطلب (${status})`;
}

function translateDbError(data, status) {
  const code = String((data && data.code) || '');
  const msg = String((data && data.message) || '');
  const details = String((data && (data.details || data.hint)) || '');
  if (code === 'PGRST202' || code === '42883' || /Could not find the function/i.test(msg))
    return 'قاعدة البيانات غير مهيأة بالكامل — نفّذ ملفات SQL (migrations) في مشروع Supabase أولاً';
  if (code === '42P01' || /relation .* does not exist/i.test(msg))
    return 'جدول بيانات مفقود — نفّذ ملفات SQL (migrations) في مشروع Supabase أولاً';
  if (code === '42501' || /permission denied|row-level security/i.test(msg))
    return 'ليس لديك صلاحية لتنفيذ هذا الإجراء على هذه البيانات';
  if (code === '23505' || /duplicate key/i.test(msg)) {
    if (/slug/i.test(msg + details)) return 'هذا المعرف المختصر (slug) مستخدم لمتجر آخر';
    if (/order_number|idempotency/i.test(msg + details)) return 'تم إنشاء الطلب بالفعل';
    if (/categories/i.test(msg + details)) return 'يوجد قسم بنفس الاسم بالفعل';
    if (/coupons/i.test(msg + details)) return 'يوجد كوبون بنفس الكود بالفعل';
    if (/product_variants/i.test(msg + details)) return 'يوجد لون ومقاس مكرر في المنتج';
    return 'هذا العنصر موجود بالفعل';
  }
  if (code === '23503' || /foreign key/i.test(msg)) return 'لا يمكن تنفيذ العملية لارتباط هذا العنصر بعناصر أخرى';
  if (code === '23514' || /violates check constraint/i.test(msg)) {
    if (/color|_color|primary_dark|background_dark/.test(msg + details)) return 'قيمة لون غير صالحة، استخدم صيغة #RRGGBB';
    if (/compare_at_price|products/.test(msg + details)) return 'تأكد أن السعر أكبر من صفر وأن السعر قبل الخصم أعلى من السعر الحالي';
    if (/stock/.test(msg + details)) return 'الكمية المتاحة لا يمكن أن تكون أقل من صفر';
    if (/price|total|subtotal/.test(msg + details)) return 'قيمة رقمية غير صالحة';
    return 'البيانات المدخلة لا تستوفي الشروط المطلوبة';
  }
  if (code === '23502' || /null value/i.test(msg)) return 'يرجى تعبئة جميع الحقول المطلوبة';
  if (code === '22P02' || /invalid input syntax/i.test(msg)) return 'صيغة بيانات غير صالحة';
  if (code === 'P0002' || code === 'P0001' || code === '22023') return msg;
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'تعذر الاتصال بالخادم، تحقق من اتصالك بالإنترنت';
  return msg || `فشل تنفيذ العملية (${status})`;
}

async function refreshSession() {
  if (!session || !session.refresh_token) return false;
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const res = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: config.anonKey },
        body: JSON.stringify({ refresh_token: session.refresh_token }),
      });
      if (!res.ok) { clearSession(); return false; }
      const data = await res.json();
      if (!data.access_token) { clearSession(); return false; }
      saveSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token || session.refresh_token,
        user: data.user || session.user,
      });
      return true;
    } catch { return false; }
    finally { refreshing = null; }
  })();
  return refreshing;
}

export async function request(method, path, { body, headers = {}, auth = true, prefer, retry = true, base } = {}) {
  if (!isConfigured() && !base) throw new ApiError('لوحة التحكم غير مرتبطة بمشروع Supabase بعد', 0, 'not_configured');
  const url = (base || config.url) + path;
  // `apikey` is ALWAYS required (Auth, REST and Storage alike); user JWT is
  // attached only when `auth` is requested and a session exists.
  const h = { Accept: 'application/json', apikey: config.anonKey, ...headers };
  if (auth && session && session.access_token) h.Authorization = `Bearer ${session.access_token}`;
  if (body !== undefined && !(body instanceof Blob) && !(body instanceof FormData) && typeof body !== 'string') {
    h['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  if (prefer) h.Prefer = prefer;
  // Safe-to-repeat requests are retried on network failures / timeouts / 5xx,
  // because phone networks can drop a request sporadically. Non-idempotent
  // writes are sent once only, so they can never be duplicated by a retry.
  const canRetryNet = method === 'GET' || method === 'HEAD'
    || path.startsWith('/auth/v1/token')
    || path.includes('/rpc/validate_coupon')
    || path.includes('/rpc/create_order');
  const maxAttempts = canRetryNet ? 3 : 1;
  const attemptTimeout = 18000;
  let res = null;
  let lastErr = null;
  let attempt = 0;
  for (attempt = 1; attempt <= maxAttempts; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), attemptTimeout);
    try {
      res = await fetch(url, { method, headers: h, body, signal: ctl.signal });
      clearTimeout(timer);
      if (res.status >= 500 && attempt < maxAttempts) { await new Promise(r => setTimeout(r, 1000 * attempt)); continue; }
      break;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < maxAttempts) { await new Promise(r => setTimeout(r, 1200 * attempt)); continue; }
    }
  }
  if (!res) {
    const err = lastErr;
    const ename = (err && err.name) || 'Error';
    const emsg = (err && err.message) || String(err);
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    let host = ''; try { host = new URL(url).host; } catch {}
    const detail = ename + ': ' + emsg
      + (ename === 'AbortError' ? ' (انتهت مهلة المحاولة بعد ' + Math.round(attemptTimeout / 1000) + ' ثانية)' : '')
      + (maxAttempts > 1 ? ' · بعد ' + maxAttempts + ' محاولات' : '')
      + (offline ? ' · الجهاز يشير إلى عدم وجود اتصال بالإنترنت' : '')
      + (host ? ' · الخادم: ' + host : '');
    throw new ApiError('تعذر الاتصال بالخادم', 0, 'network', detail);
  }
  if (res.status === 401 && auth && retry && session && session.refresh_token) {
    if (await refreshSession()) return request(method, path, { body, headers, prefer, retry: false, base });
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const isAuth = path.startsWith('/auth/');
    const msg = isAuth ? translateAuthError(data, res.status) : translateDbError(data, res.status);
    const code = (data && (data.code || data.error_code)) || '';
    let raw = '';
    if (data && typeof data === 'object') raw = data.msg || data.message || data.error_description || data.error || '';
    const detail = 'HTTP ' + res.status + (code ? ' · ' + code : '') + (raw ? ': ' + String(raw).slice(0, 300) : '');
    throw new ApiError(msg, res.status, code, detail);
  }
  return data;
}

// ---------- Auth ----------
export async function signIn(email, password) {
  // Only the e-mail is trimmed. The password is sent byte-for-byte as typed
  // (no trim, no case change, UTF-8 JSON).
  const data = await request('POST', '/auth/v1/token?grant_type=password', { body: { email: String(email).trim(), password: String(password) }, auth: false });
  if (!data || !data.access_token) throw new ApiError('تعذر تسجيل الدخول', 401);
  saveSession({ access_token: data.access_token, refresh_token: data.refresh_token, user: data.user });
  return data.user;
}
export async function signUp(email, password, meta = {}) {
  const redirectTo = typeof location !== 'undefined' ? location.href.split('#')[0] : '';
  const q = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
  const data = await request('POST', '/auth/v1/signup' + q, { body: { email: String(email).trim(), password, data: meta }, auth: false });
  if (data && data.access_token) {
    saveSession({ access_token: data.access_token, refresh_token: data.refresh_token, user: data.user });
    return { needsConfirm: false, user: data.user };
  }
  if (data && data.id && !data.session) return { needsConfirm: true, user: data };
  if (data && data.user && !data.access_token) return { needsConfirm: true, user: data.user };
  return { needsConfirm: true, user: data && data.user };
}
export async function signOut() {
  try { if (session) await request('POST', '/auth/v1/logout', { body: {} }); } catch {}
  clearSession();
}
export async function resetPassword(email) {
  const redirectTo = typeof location !== 'undefined' ? location.href.split('#')[0] : '';
  const q = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
  await request('POST', '/auth/v1/recover' + q, { body: { email: String(email).trim() }, auth: false });
}
export async function updatePassword(password) {
  await request('PUT', '/auth/v1/user', { body: { password } });
}

// ---------- PostgREST query builder ----------
class Query {
  constructor(table) { this.table = table; this.params = []; this.method = 'GET'; this.body = undefined; this._single = null; this._head = false; this._prefer = []; this._count = null; }
  select(cols = '*', opts = {}) {
    if (this.method === 'GET') this.params.push(['select', cols]);
    else if (opts.afterWrite !== false) this._returning = cols;
    if (opts.count) this._count = opts.count;
    if (opts.head) this._head = true;
    return this;
  }
  eq(col, val) { this.params.push([col, `eq.${String(val)}`]); return this; }
  neq(col, val) { this.params.push([col, `neq.${String(val)}`]); return this; }
  gt(col, val) { this.params.push([col, `gt.${String(val)}`]); return this; }
  gte(col, val) { this.params.push([col, `gte.${String(val)}`]); return this; }
  lt(col, val) { this.params.push([col, `lt.${String(val)}`]); return this; }
  lte(col, val) { this.params.push([col, `lte.${String(val)}`]); return this; }
  like(col, pat) { this.params.push([col, `ilike.${String(pat)}`]); return this; }
  is(col, val) { this.params.push([col, `is.${val === null ? 'null' : val}`]); return this; }
  in(col, vals) { this.params.push([col, `in.(${vals.map(v => `"${String(v).replace(/"/g, '\\"')}"`).join(',')})`]); return this; }
  order(col, opts = {}) { this.params.push(['order', `${col}.${opts.ascending === false ? 'desc' : 'asc'}${opts.nullsFirst === false ? '.nullslast' : ''}`]); return this; }
  limit(n) { this.params.push(['limit', String(n)]); return this; }
  range(from, to) { this.params.push(['offset', String(from)], ['limit', String(to - from + 1)]); return this; }
  insert(values) { this.method = 'POST'; this.body = values; this._prefer.push('return=representation'); return this; }
  update(values) { this.method = 'PATCH'; this.body = values; this._prefer.push('return=representation'); return this; }
  upsert(values, onConflict) { this.method = 'POST'; this.body = values; this._prefer.push('return=representation', 'resolution=merge-duplicates'); if (onConflict) this.params.push(['on_conflict', onConflict]); return this; }
  delete() { this.method = 'DELETE'; this._prefer.push('return=representation'); return this; }
  single() { this._single = 'single'; return this; }
  maybeSingle() { this._single = 'maybe'; return this; }
  _url() {
    const qs = new URLSearchParams();
    for (const [k, v] of this.params) qs.append(k, v);
    const s = qs.toString();
    return `/rest/v1/${encodeURIComponent(this.table)}${s ? '?' + s : ''}`;
  }
  then(resolve, reject) { return this._run().then(resolve, reject); }
  async _run() {
    const headers = {};
    if (this._count) headers['Prefer'] = `count=${this._count}`;
    if (this._head) headers['Prefer'] = (headers['Prefer'] ? headers['Prefer'] + ',' : '') + 'count=exact';
    if (this._prefer.length) headers['Prefer'] = [...new Set([...this._prefer, ...(headers['Prefer'] ? headers['Prefer'].split(',') : [])])].join(',');
    if (this._single === 'single') headers['Accept'] = 'application/vnd.pgrst.object+json';
    const res = await request(this.method, this._url(), { body: this.body, headers });
    return this._single === 'maybe' && Array.isArray(res) ? (res[0] ?? null) : res;
  }
}
export function from(table) { return new Query(table); }

export async function rpc(name, args = {}) {
  return request('POST', `/rest/v1/rpc/${encodeURIComponent(name)}`, { body: args });
}

// ---------- Storage ----------
export async function uploadImage(bucket, path, blob, onProgress) {
  const url = `${config.url}/storage/v1/object/${bucket}/${path}`;
  // fetch does not report upload progress; XHR does and keeps the UI honest.
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('apikey', config.anonKey);
    if (currentAccessToken()) xhr.setRequestHeader('Authorization', `Bearer ${currentAccessToken()}`);
    xhr.setRequestHeader('Content-Type', blob.type || 'image/jpeg');
    xhr.setRequestHeader('x-upsert', 'true');
    xhr.setRequestHeader('cache-control', '3600');
    xhr.upload.onprogress = (e) => { if (onProgress && e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100)); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(path);
      else {
        let msg = '';
        try { const d = JSON.parse(xhr.responseText); msg = d.message || d.error || ''; } catch {}
        if (xhr.status === 413 || /too large|exceeded/i.test(msg)) reject(new ApiError('حجم الصورة أكبر من المسموح (10 ميجابايت)', xhr.status));
        else if (xhr.status === 403 || /row-level security|not authorized/i.test(msg)) reject(new ApiError('ليس لديك صلاحية لرفع الصور إلى مجلد هذا المتجر — تأكد من تسجيل الدخول كصاحب المتجر', xhr.status));
        else if (/bucket/i.test(msg)) reject(new ApiError('مجلد التخزين غير موجود — نفّذ ملف 0004_storage.sql في Supabase', xhr.status));
        else reject(new ApiError(msg || `فشل رفع الصورة (${xhr.status})`, xhr.status));
      }
    };
    xhr.onerror = () => reject(new ApiError('تعذر رفع الصورة، تحقق من اتصالك بالإنترنت', 0));
    xhr.send(blob);
  });
}
export function publicUrl(bucket, path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return `${config.url}/storage/v1/object/public/${bucket}/${path}`;
}
export function deleteObject(bucket, path) {
  return request('DELETE', `/storage/v1/object/${bucket}/${path}`).catch(() => null);
}
export async function checkConnection(timeoutMs = 12000) {
  if (!isConfigured()) return { ok: false, error: 'لم يُضبط رابط المشروع أو المفتاح العام', status: 0 };
  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      // A lightweight, RLS-protected REST read: HTTP 200 means URL + publishable key are accepted.
      const res = await fetch(`${config.url}/rest/v1/stores?select=id&limit=1`, {
        headers: { apikey: config.anonKey, Accept: 'application/json' }, signal: ctl.signal,
      });
      if (res.ok) return { ok: true, status: res.status };
      let msg = `HTTP ${res.status}`;
      try { const d = await res.json(); msg = d.message || d.error_description || d.error || msg; } catch {}
      return { ok: false, error: msg, status: res.status };
    } catch (e) {
      lastErr = e;
      if (attempt < 2) { await new Promise(r => setTimeout(r, 1000)); continue; }
    } finally { clearTimeout(timer); }
  }
  const e = lastErr;
  const ename = (e && e.name) || 'Error';
  const emsg = (e && e.message) || String(e);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  let host = ''; try { host = new URL(config.url).host; } catch {}
  const detail = ename + ': ' + emsg
    + (ename === 'AbortError' ? ' (انتهت مهلة المحاولة بعد ' + Math.round(timeoutMs / 1000) + ' ثانية)' : '')
    + ' · بعد محاولتين'
    + (offline ? ' · الجهاز يشير إلى عدم وجود اتصال بالإنترنت' : '')
    + (host ? ' · الخادم: ' + host : '');
  return { ok: false, error: detail, status: 0 };
}
export async function refreshConfigFromProject() {
  return (await checkConnection()).ok;
}
