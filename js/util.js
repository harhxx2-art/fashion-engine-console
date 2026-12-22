// DOM helpers, formatting, icons, toasts, modals, validation
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v; // only for trusted static strings (icons)
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k in node && k !== 'list' && typeof v !== 'object') { try { node[k] = v; } catch { node.setAttribute(k, v); } }
    else node.setAttribute(k, v === true ? '' : v);
  }
  const add = (c) => {
    if (c === undefined || c === null || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else if (c instanceof Node) node.appendChild(c);
    else node.appendChild(document.createTextNode(String(c)));
  };
  children.forEach(add);
  return node;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
export function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ---------- Icons (static, trusted) ----------
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  box: '<path d="M21 8 12 3 3 8l9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  orders: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/><path d="m3 17 9 5 9-5" opacity=".5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  tag: '<path d="M20 12 12 20l-8-8V4h8l8 8Z"/><circle cx="8.5" cy="8.5" r="1.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5c2.4.7 4 2.4 4 5.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.5 1Z"/>',
  store: '<path d="M3 9 4.5 4h15L21 9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v9h14v-9"/><path d="M10 21v-5h4v5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A16.7 16.7 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 4.4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  back: '<path d="m9 6 6 6-6 6"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 20h16"/>',
  camera: '<path d="M4 7h3l2-3h6l2 3h3v13H4V7Z"/><circle cx="12" cy="13" r="4"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  alert: '<path d="M12 3 2 21h20L12 3Z"/><path d="M12 10v5M12 18v.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7v.01"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.6 2Z"/>',
  whats: '<path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8.5 8.5c.5 2.5 3 5 5.5 5.5l1-1.5 2 1"/>',
  map: '<path d="M12 22s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/>',
  download: '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  sparkles: '<path d="m12 3 1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z"/><path d="m19 15 .8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  minus: '<path d="M5 12h14"/>',
  star: '<path d="m12 3 2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8L12 3Z"/>',
  fire: '<path d="M12 22c4.4 0 7-2.8 7-7 0-3-1.5-5-3-6 .5 2-1 3.5-2 4 0-4-2-7-5-9 .5 3-1.5 5-3 7-1.2 1.6-1 3-1 4 0 4.2 2.6 7 7 7Z"/>',
  copy2: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20Z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/>',
  chevron: '<path d="m15 6-6 6 6 6"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h14v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M16 13h2"/>',
  truck: '<path d="M3 6h11v10H3V6Z"/><path d="M14 9h4l3 3v4h-7V9Z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  percent: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h2l4 4V6L6 10H4a1 1 0 0 0-1 1Z"/><path d="M14 8a5 5 0 0 1 0 8"/><path d="M17 5a9 9 0 0 1 0 14"/>',
  heart: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11Z"/>',
  edit2: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
};
export function icon(name, cls = '') {
  const body = P[name] || P.info;
  const svg = `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const span = document.createElement('span');
  span.innerHTML = svg;
  return span.firstChild;
}
export function iconEl(name, cls) { return icon(name, cls); }

// ---------- Formatting ----------
export function fmtNum(n) {
  const v = Number(n || 0);
  if (!isFinite(v)) return '0';
  const r = Math.round(v * 100) / 100;
  if (Math.abs(r - Math.round(r)) < 0.005) return String(Math.round(r));
  return r.toFixed(2);
}
export function money(n, currency = 'ج.م') { return `${fmtNum(n)} ${currency}`; }
export function fmtDate(iso, withTime = true) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const date = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  if (!withTime) return date;
  const time = new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit' }).format(d);
  return `${date} · ${time}`;
}
export function timeAgo(iso) {
  if (!iso) return '';
  const t = new Date(iso).getTime(); if (isNaN(t)) return '';
  const diff = Math.max(0, Date.now() - t);
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'الآن';
  if (m < 60) return `منذ ${m} دقيقة`;
  const h = Math.floor(m / 60);
  if (h < 24) return `منذ ${h} ساعة`;
  const d = Math.floor(h / 24);
  if (d < 30) return `منذ ${d} يوم`;
  return fmtDate(iso, false);
}
export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '؟';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}
export const STATUS = {
  NEW: { label: 'جديد', cls: 'blue' },
  CONFIRMING: { label: 'قيد التأكيد', cls: 'amber' },
  PREPARING: { label: 'قيد التجهيز', cls: 'gold' },
  OUT_FOR_DELIVERY: { label: 'خرج للتوصيل', cls: 'blue' },
  DELIVERED: { label: 'تم التسليم', cls: 'green' },
  CANCELLED: { label: 'ملغي', cls: 'red' },
};
export const STATUS_FLOW = ['NEW', 'CONFIRMING', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
export function statusChip(status) {
  const s = STATUS[status] || { label: status, cls: '' };
  return el('span', { class: `chip ${s.cls}` }, s.label);
}
export function paymentLabel(m) { return m === 'PICKUP' ? 'الدفع في المحل' : 'الدفع عند الاستلام'; }
export function discountPercent(price, compare) {
  const p = Number(price || 0), c = Number(compare || 0);
  if (!c || c <= p || p <= 0) return 0;
  return Math.min(99, Math.round((1 - p / c) * 100));
}
export function normalizePhone(input) {
  const d = String(input || '').replace(/\D/g, '');
  if (d.startsWith('0020')) return '0' + d.slice(4);
  if (d.startsWith('20') && d.length === 12) return '0' + d.slice(2);
  return d;
}
export function isValidPhone(input) { return /^(01[0125][0-9]{8}|\+201[0125][0-9]{8}|201[0125][0-9]{8})$/.test(String(input || '').trim()); }
export function isValidEmail(input) { return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(String(input || '').trim()); }
export function slugify(s) {
  return String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}
export const EMOJI_FALLBACK = '🖼️';

// ---------- Toasts ----------
export function toast(msg, type = '') {
  const root = document.getElementById('toasts');
  if (!root) return;
  const t = el('div', { class: `toast ${type}` }, icon(type === 'err' ? 'alert' : type === 'ok' ? 'check' : type === 'warn' ? 'alert' : 'info'), el('span', {}, msg));
  root.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 320); }, type === 'err' ? 5200 : 3200);
}

// ---------- Modal ----------
export function openModal({ title, body, actions = [], onClose, full = false }) {
  const root = document.getElementById('modal-root');
  const scrim = el('div', { class: 'modal-scrim' });
  const modal = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' });
  const close = () => { scrim.remove(); document.body.style.overflow = ''; onClose && onClose(); };
  const head = el('div', { class: 'modal-head' }, el('h2', {}, title), el('button', { class: 'btn icon sm ghost', type: 'button', 'aria-label': 'إغلاق', onclick: close }, icon('close')));
  const bodyWrap = el('div', { class: 'modal-body' });
  if (Array.isArray(body)) body.forEach(b => bodyWrap.appendChild(b)); else if (body) bodyWrap.appendChild(body);
  modal.appendChild(head); modal.appendChild(bodyWrap);
  if (actions.length) {
    const foot = el('div', { class: 'modal-foot' });
    actions.forEach(a => foot.appendChild(a));
    modal.appendChild(foot);
  }
  scrim.appendChild(modal);
  scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
  root.appendChild(scrim);
  document.body.style.overflow = 'hidden';
  return { close, modal, body: bodyWrap };
}
export function confirmDialog({ title, message, confirmText = 'تأكيد', danger = false, onConfirm }) {
  const cancel = el('button', { class: 'btn ghost', onclick: () => m.close() }, 'إلغاء');
  const ok = el('button', { class: `btn ${danger ? 'danger' : ''}`, onclick: async () => { ok.disabled = true; try { await onConfirm(); m.close(); } catch (e) { toast(e.message || 'تعذر تنفيذ الإجراء', 'err'); ok.disabled = false; } } }, confirmText);
  const m = openModal({ title, body: el('p', { class: 'muted' }, message), actions: [cancel, ok] });
  return m;
}

// ---------- File helpers ----------
export function fileToDataUrl(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('تعذر قراءة الملف')); r.readAsDataURL(file); });
}
export async function compressImage(file, maxSide = 1400, quality = 0.86) {
  if (!file || !file.type.startsWith('image/')) throw new Error('يرجى اختيار صورة');
  if (file.type === 'image/svg+xml') throw new Error('صيغة SVG غير مدعومة، استخدم JPG أو PNG');
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch {
    const url = URL.createObjectURL(file);
    try {
      bitmap = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('تعذر قراءة الصورة')); im.src = url; });
    } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  }
  const w = bitmap.width || bitmap.naturalWidth, h = bitmap.height || bitmap.naturalHeight;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const outW = Math.max(1, Math.round(w * scale)), outH = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement('canvas'); canvas.width = outW; canvas.height = outH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(bitmap, 0, 0, outW, outH);
  if (bitmap.close) bitmap.close();
  const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', quality));
  if (!blob) throw new Error('تعذر تجهيز الصورة');
  return blob;
}
export function downloadText(filename, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('تم النسخ', 'ok'); }
  catch {
    const ta = el('textarea', { value: text, style: { position: 'fixed', opacity: '0' } });
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('تم النسخ', 'ok'); } catch { toast('تعذر النسخ', 'err'); } ta.remove();
  }
}
export function debounce(fn, ms = 300) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export function skeletonCards(n = 4, h = 110) {
  return el('div', { class: 'col' }, ...Array.from({ length: n }, () => el('div', { class: 'skeleton', style: { height: h + 'px', borderRadius: '18px' } })));
}
export function emptyState(iconName, title, text, action) {
  return el('div', { class: 'empty' },
    el('div', { class: 'empty-icon' }, icon(iconName)),
    el('h3', {}, title),
    text ? el('p', { class: 'small' }, text) : null,
    action || null);
}
export function field(label, input, hint, err) {
  return el('div', { class: 'field' }, el('label', {}, label), input, hint ? el('div', { class: 'hint' }, hint) : null, err ? el('div', { class: 'err-msg' }, err) : null);
}
export function setFieldError(input, msg) {
  const f = input.closest('.field');
  if (!f) return;
  input.classList.toggle('err', !!msg);
  let e = f.querySelector('.err-msg');
  if (msg) { if (!e) { e = el('div', { class: 'err-msg' }); f.appendChild(e); } e.textContent = msg; }
  else if (e) e.remove();
}
export function banner(type, text) {
  return el('div', { class: `banner ${type}` }, icon(type === 'ok' ? 'check' : type === 'error' ? 'alert' : type === 'warn' ? 'alert' : 'info'), el('div', {}, text));
}
