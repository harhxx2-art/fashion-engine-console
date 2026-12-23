import { el, icon, money, fmtNum, discountPercent, toast, banner, openModal, confirmDialog, emptyState, skeletonCards, field, setFieldError, compressImage, clear, statusChip } from '../util.js?v=7';
import * as sb from '../sb.js?v=7';
import { state, route, navigate, setTopbar, setView, currency, reloadCategories } from '../app.js?v=7';

const COMMON_SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];
const uid = () => 'tmp-' + Math.random().toString(36).slice(2, 10);

// ============================================================ LIST
route(/^\/products$/, async () => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً من إدارة المنظومة.');
  setTopbar('المنتجات', 'إدارة منتجات المتجر ونشرها', { actions: [el('button', { class: 'btn sm', onclick: () => navigate('/products/new') }, icon('plus'), 'منتج')] });

  const wrap = el('div', { class: 'col gap-14 fade-in' });
  const search = el('input', { class: 'input', placeholder: 'ابحث باسم المنتج…', type: 'search' });
  const chips = el('div', { class: 'chips-scroll' });
  const grid = el('div');
  wrap.append(el('div', { class: 'searchbar' }, icon('search'), search), chips, grid);
  setView(wrap);

  let products = [];
  let filter = 'all';
  const FILTERS = [['all', 'الكل'], ['active', 'منشور'], ['draft', 'مسودة'], ['featured', 'مميز'], ['best', 'الأكثر مبيعًا'], ['low', 'مخزون منخفض'], ['out', 'نفد المخزون']];

  const render = () => {
    const q = search.value.trim().toLowerCase();
    const threshold = Number(state.settings?.low_stock_threshold ?? 5);
    const list = products.filter(p => {
      if (q && !String(p.name).toLowerCase().includes(q)) return false;
      const stock = (p.product_variants || []).filter(v => v.is_active !== false).reduce((s, v) => s + Number(v.stock || 0), 0);
      if (filter === 'active') return p.is_active;
      if (filter === 'draft') return !p.is_active;
      if (filter === 'featured') return p.is_featured;
      if (filter === 'best') return p.is_best_seller;
      if (filter === 'low') return p.is_active && stock > 0 && stock <= threshold;
      if (filter === 'out') return stock === 0;
      return true;
    });
    clear(chips);
    FILTERS.forEach(([k, label]) => chips.appendChild(el('button', { class: `chip ${filter === k ? 'active' : ''}`, onclick: () => { filter = k; render(); } }, label)));
    clear(grid);
    if (!list.length) {
      grid.appendChild(products.length
        ? emptyState('search', 'لا توجد نتائج مطابقة', 'جرّب تغيير كلمة البحث أو الفلتر.')
        : el('div', { class: 'card' }, emptyState('box', 'لا توجد منتجات بعد', 'ابدأ بإضافة أول منتج: أضف الصور، السعر، المقاسات والألوان ثم انشره ليظهر في تطبيق العملاء.',
            el('button', { class: 'btn', onclick: () => navigate('/products/new') }, icon('plus'), 'إضافة أول منتج'))));
      return;
    }
    const cur = currency();
    const g = el('div', { class: 'prod-grid' });
    list.forEach(p => {
      const variants = (p.product_variants || []).filter(v => v.is_active !== false);
      const stock = variants.reduce((s, v) => s + Number(v.stock || 0), 0);
      const img = (p.product_images || []).sort((a, b) => a.sort_order - b.sort_order)[0]?.url;
      const cat = state.categories.find(c => c.id === p.category_id);
      const disc = discountPercent(p.price, p.compare_at_price);
      const stockCls = stock === 0 ? 'out' : stock <= threshold ? 'low' : '';
      const card = el('div', { class: 'prod-card' },
        el('button', { class: 'thumb', style: { border: 'none', padding: 0, cursor: 'pointer', background: 'var(--surface-3)' }, onclick: () => navigate('/products/' + p.id) },
          img ? el('img', { src: img, alt: p.name, loading: 'lazy' }) : el('div', { class: 'ph' }, icon('image')),
          el('div', { class: 'badges' },
            el('span', { class: `chip ${p.is_active ? 'green' : 'amber'}` }, p.is_active ? 'منشور' : 'مسودة'),
            p.is_featured ? el('span', { class: 'chip gold' }, 'مميز') : null,
            p.is_best_seller ? el('span', { class: 'chip blue' }, 'الأكثر مبيعًا') : null)),
        el('div', { class: 'info' },
          el('div', { class: 'p-name' }, p.name),
          el('div', { class: 'small muted ellipsis' }, cat ? cat.name : 'بدون قسم'),
          el('div', { class: 'row gap-6 wrap' },
            el('span', { class: 'p-price' }, money(p.price, cur)),
            p.compare_at_price ? el('span', { class: 'p-old' }, money(p.compare_at_price, cur)) : null,
            disc ? el('span', { class: 'chip red', style: { fontSize: '10.5px', padding: '2px 7px' } }, `-${disc}%`) : null),
          el('div', { class: 'row between' },
            el('span', { class: `p-stock ${stockCls}` }, stock === 0 ? 'نفد المخزون' : `${stock} قطعة`),
            el('div', { class: 'row gap-4' },
              el('button', { class: 'btn xs ghost', title: p.is_active ? 'إخفاء من المتجر' : 'نشر في المتجر', onclick: async (e) => { e.stopPropagation(); await togglePublish(p); } }, icon(p.is_active ? 'eyeOff' : 'eye')),
              el('button', { class: 'btn xs ghost', title: 'معاينة', onclick: () => navigate(`/products/${p.id}/preview`) }, icon('eye')),
              el('button', { class: 'btn xs ghost', title: 'تعديل', onclick: () => navigate('/products/' + p.id) }, icon('edit')))))
      );
      g.appendChild(card);
    });
    grid.appendChild(g);
  };

  const togglePublish = async (p) => {
    const next = !p.is_active;
    try {
      await sb.from('products').update({ is_active: next }).eq('id', p.id).eq('store_id', store.id);
      p.is_active = next;
      toast(next ? 'تم نشر المنتج وأصبح ظاهراً في تطبيق العملاء' : 'تم إخفاء المنتج عن العملاء', 'ok');
      render();
    } catch (e) { toast(e.message || 'تعذر تحديث حالة المنتج', 'err'); }
  };

  search.addEventListener('input', render);
  clear(grid).appendChild(skeletonCards(2, 190));
  try {
    const rows = await sb.from('products').select('id,category_id,name,price,compare_at_price,is_active,is_featured,is_best_seller,created_at,product_images(url,sort_order),product_variants(id,color_name,color_hex,size,stock,is_active)')
      .eq('store_id', store.id).order('created_at', { ascending: false });
    products = Array.isArray(rows) ? rows : [];
    render();
  } catch (e) {
    clear(grid).appendChild(el('div', { class: 'card' }, banner('error', e.message), el('button', { class: 'btn soft mt-12', onclick: () => renderRouteRetry() }, 'إعادة المحاولة')));
  }
  return wrap;
});
function renderRouteRetry() { window.dispatchEvent(new HashChangeEvent('hashchange')); }

// ============================================================ FORM (new / edit)
route(/^\/products\/(?!new$)([^/]+)$/, async ({ params }) => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً.');
  const id = params[0];
  setTopbar('تعديل المنتج', 'تحديث البيانات والأسعار والمخزون', { back: () => navigate('/products') });
  setView(skeletonCards(3, 150));
  if (!state.categories.length) { try { await reloadCategories(); } catch {} }
  let product = null;
  try {
    const rows = await sb.from('products').select('*,product_images(id,url,sort_order),product_variants(id,color_name,color_hex,size,stock,sku,is_active)').eq('id', id).eq('store_id', store.id).limit(1);
    product = Array.isArray(rows) ? rows[0] : null;
  } catch (e) { return el('div', { class: 'card' }, banner('error', e.message)); }
  if (!product) return el('div', { class: 'card' }, emptyState('box', 'المنتج غير موجود', 'ربما تم حذفه أو أنه لا يتبع هذا المتجر.', el('button', { class: 'btn', onclick: () => navigate('/products') }, 'العودة للمنتجات')));
  return renderProductForm(product);
});

route(/^\/products\/new$/, async () => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً.');
  setTopbar('منتج جديد', 'أضف الصور والأسعار والمقاسات ثم انشر', { back: () => navigate('/products') });
  if (!state.categories.length) { try { await reloadCategories(); } catch {} }
  return renderProductForm(null);
});

function renderProductForm(existing) {
  const store = state.store;
  const cur = currency();
  const isNew = !existing;
  const model = {
    id: existing?.id || null,
    name: existing?.name || '',
    description: existing?.description || '',
    brand: existing?.brand || '',
    category_id: existing?.category_id || (state.categories[0]?.id || ''),
    price: existing?.price ?? '',
    compare_at_price: existing?.compare_at_price ?? '',
    is_active: existing ? !!existing.is_active : false,
    is_featured: !!existing?.is_featured,
    is_best_seller: !!existing?.is_best_seller,
    images: (existing?.product_images || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).map(i => ({ url: i.url })),
    variants: (existing?.product_variants || []).map(v => ({ id: v.id, color_name: v.color_name, color_hex: v.color_hex || '#888888', size: v.size, stock: Number(v.stock || 0), is_active: v.is_active !== false })),
    removedImageUrls: [],
    removedVariantIds: [],
  };
  // de-duplicate identical color+size rows if any legacy data
  const seen = new Set();
  model.variants = model.variants.filter(v => { const k = v.color_name + '|' + v.size; if (seen.has(k)) return false; seen.add(k); return true; });
  const originalVariantIds = new Set(model.variants.map(v => v.id).filter(Boolean));
  const pendingFiles = []; // { key, blob, preview }

  const root = el('div', { class: 'col gap-14 fade-in' });
  const topBanner = el('div');

  // ---------- Basic info ----------
  const nameIn = el('input', { class: 'input', placeholder: 'مثال: تيشيرت قطن كلاسيك', value: model.name, maxlength: 200 });
  const brandIn = el('input', { class: 'input', placeholder: 'اسم البراند (اختياري)', value: model.brand });
  const descIn = el('textarea', { class: 'input', placeholder: 'اكتب وصف المنتج: الخامة، القصة، المناسبة…', maxlength: 4000 }, model.description);
  const catSel = el('select', { class: 'input' });
  const fillCats = (selected) => {
    clear(catSel);
    if (!state.categories.length) catSel.appendChild(el('option', { value: '' }, 'لا توجد أقسام — أضف قسماً'));
    state.categories.forEach(c => catSel.appendChild(el('option', { value: c.id, selected: c.id === selected }, c.name)));
  };
  fillCats(model.category_id);
  catSel.addEventListener('change', () => { model.category_id = catSel.value; });
  const addCatBtn = el('button', { class: 'btn sm ghost', type: 'button', onclick: () => openCategoryModal(async (cat) => {
    await reloadCategories();
    model.category_id = cat.id;
    fillCats(cat.id);
    toast('تمت إضافة القسم', 'ok');
  }) }, icon('plus'), 'قسم جديد');
  nameIn.addEventListener('input', () => { model.name = nameIn.value; setFieldError(nameIn, ''); });
  brandIn.addEventListener('input', () => { model.brand = brandIn.value; });
  descIn.addEventListener('input', () => { model.description = descIn.value; });

  // ---------- Pricing ----------
  const priceIn = el('input', { class: 'input', type: 'number', inputmode: 'decimal', min: '0', step: '0.5', placeholder: '0', value: model.price === '' ? '' : String(model.price) });
  const compareIn = el('input', { class: 'input', type: 'number', inputmode: 'decimal', min: '0', step: '0.5', placeholder: 'اتركه فارغاً بدون خصم', value: model.compare_at_price === '' || model.compare_at_price == null ? '' : String(model.compare_at_price) });
  const discHint = el('div', { class: 'chip red hidden' });
  const updateDisc = () => {
    const p = Number(priceIn.value), c = Number(compareIn.value);
    const d = discountPercent(p, c);
    if (d > 0) { discHint.textContent = `خصم ${d}%`; discHint.classList.remove('hidden'); } else discHint.classList.add('hidden');
    setFieldError(priceIn, ''); setFieldError(compareIn, '');
  };
  priceIn.addEventListener('input', () => { model.price = priceIn.value; updateDisc(); });
  compareIn.addEventListener('input', () => { model.compare_at_price = compareIn.value; updateDisc(); });

  // ---------- Images ----------
  const imgGrid = el('div', { class: 'image-grid' });
  const fileInput = el('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden' });
  const camInput = el('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'hidden' });
  const renderImages = () => {
    clear(imgGrid);
    model.images.forEach((im, idx) => {
      const src = im.url || im.preview;
      const tile = el('div', { class: `image-tile ${im.uploading ? 'uploading' : ''}` },
        src ? el('img', { src, alt: '' }) : null,
        el('button', { type: 'button', class: 'rm', title: 'حذف الصورة', onclick: () => { removeImage(idx); } }, icon('close')),
        idx === 0 && !im.uploading ? el('span', { class: 'cover-tag' }, 'الصورة الرئيسية') : null,
        idx > 0 && !im.uploading ? el('button', { type: 'button', class: 'make-cover', title: 'اجعلها الصورة الرئيسية', onclick: () => { const [x] = model.images.splice(idx, 1); model.images.unshift(x); renderImages(); } }) : null);
      imgGrid.appendChild(tile);
    });
    // pending previews are mirrored into model.images (with .file) so ordering works
    const addTile = el('button', { type: 'button', class: 'image-add', onclick: () => fileInput.click() }, icon('plus'), 'إضافة صور');
    const camTile = el('button', { type: 'button', class: 'image-add', onclick: () => camInput.click() }, icon('camera'), 'التقاط صورة');
    imgGrid.append(addTile, camTile);
  };
  const removeImage = (idx) => {
    const [im] = model.images.splice(idx, 1);
    if (im.url) model.removedImageUrls.push(im.url);
    if (im.preview) URL.revokeObjectURL(im.preview);
    renderImages();
  };
  const onFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter(f => f && f.type.startsWith('image/'));
    if (!files.length) { if (fileList && fileList.length) toast('يرجى اختيار ملفات صور فقط (JPG / PNG / WEBP)', 'warn'); return; }
    for (const f of files) {
      const preview = URL.createObjectURL(f);
      model.images.push({ file: f, preview });
    }
    renderImages();
    toast(`تم تجهيز ${files.length} صورة — سيتم رفعها عند الحفظ`, 'ok');
    fileInput.value = ''; camInput.value = '';
    setFieldError(imgGrid, '');
  };
  fileInput.addEventListener('change', () => onFiles(fileInput.files));
  camInput.addEventListener('change', () => onFiles(camInput.files));
  imgGrid.addEventListener('click', (e) => { if (e.target === imgGrid) fileInput.click(); });
  renderImages();

  // ---------- Variants ----------
  const variantsWrap = el('div', { class: 'col gap-14' });
  const colorNameIn = el('input', { class: 'input', placeholder: 'اسم اللون (مثال: أسود)' });
  const colorHexIn = el('input', { type: 'color', value: '#1c1c1e', 'aria-label': 'لون المنتج' });
  const colorHexLbl = el('span', { class: 'small muted ltr' }, '#1C1C1E');
  colorHexIn.addEventListener('input', () => { colorHexLbl.textContent = colorHexIn.value.toUpperCase(); });
  const addColor = () => {
    const name = colorNameIn.value.trim();
    if (name.length < 1) { setFieldError(colorNameIn, 'أدخل اسم اللون'); return; }
    if (model.variants.some(v => v.color_name === name)) { setFieldError(colorNameIn, 'هذا اللون موجود بالفعل، أضف المقاسات من داخله'); return; }
    setFieldError(colorNameIn, '');
    model.variants.push({ id: null, color_name: name, color_hex: colorHexIn.value.toUpperCase(), size: '', stock: 0, is_active: true, _colorDraft: true });
    colorNameIn.value = '';
    renderVariants();
    // focus new color's size input
    setTimeout(() => { const inputs = variantsWrap.querySelectorAll('.color-box:last-child .new-size-input'); inputs[inputs.length - 1]?.focus(); }, 30);
  };
  const addColorBtn = el('button', { type: 'button', class: 'btn sm', onclick: addColor }, icon('plus'), 'إضافة اللون');
  colorNameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addColor(); } });
  colorNameIn.addEventListener('input', () => setFieldError(colorNameIn, ''));

  const colorsOf = () => {
    const out = [];
    for (const v of model.variants) if (!out.some(c => c.name === v.color_name)) out.push({ name: v.color_name, hex: v.color_hex });
    return out;
  };
  const renderVariants = () => {
    clear(variantsWrap);
    const colors = colorsOf();
    if (!colors.length) {
      variantsWrap.appendChild(el('div', { class: 'banner info' }, icon('info'), el('div', {}, 'لم تضف ألواناً ومقاسات بعد. أضف اللون أولاً ثم اختر المقاسات والكمية المتاحة لكل مقاس.')));
    }
    colors.forEach(c => {
      const rows = model.variants.filter(v => v.color_name === c.name);
      const draft = rows.find(v => v._colorDraft || v.size === '');
      const box = el('div', { class: 'variant-box color-box' });
      const head = el('div', { class: 'row' },
        el('span', { class: 'color-dot', style: { background: c.hex } }),
        el('div', { class: 'grow' }, el('div', { class: 'bold' }, c.name), el('div', { class: 'tiny muted ltr' }, c.hex)),
        el('button', { type: 'button', class: 'btn xs danger-soft', title: 'حذف اللون', onclick: () => {
          confirmDialog({ title: 'حذف اللون', message: `سيتم حذف اللون «${c.name}» وجميع مقاساته من هذا المنتج.`, confirmText: 'حذف', danger: true, onConfirm: () => {
            model.variants.filter(v => v.color_name === c.name).forEach(v => { if (v.id) model.removedVariantIds.push(v.id); });
            model.variants = model.variants.filter(v => v.color_name !== c.name);
            renderVariants();
          } });
        } }, icon('trash'), 'حذف'));
      box.appendChild(head);

      const sizesBox = el('div', { class: 'col gap-6' });
      rows.filter(v => !v._colorDraft && v.size !== '').forEach(v => {
        const stockIn = el('input', { class: 'input stock-input', type: 'number', inputmode: 'numeric', min: '0', step: '1', value: String(v.stock) });
        stockIn.addEventListener('input', () => { const n = parseInt(stockIn.value, 10); v.stock = Number.isFinite(n) && n >= 0 ? n : 0; });
        stockIn.addEventListener('blur', () => { stockIn.value = String(Math.max(0, Math.floor(Number(stockIn.value) || 0))); });
        sizesBox.appendChild(el('div', { class: 'size-row' },
          el('span', { class: 'size-name' }, v.size),
          el('div', { class: 'grow small muted' }, 'الكمية'),
          stockIn,
          el('button', { type: 'button', class: 'rm', title: 'حذف المقاس', onclick: () => {
            if (v.id) model.removedVariantIds.push(v.id);
            model.variants = model.variants.filter(x => x !== v);
            renderVariants();
          } }, icon('trash'))));
      });
      box.appendChild(sizesBox);

      // quick add sizes
      const existingSizes = new Set(rows.filter(v => v.size !== '').map(v => v.size));
      const quick = el('div', { class: 'quick-sizes' });
      COMMON_SIZES.filter(s => !existingSizes.has(s)).forEach(s => quick.appendChild(el('button', { type: 'button', onclick: () => {
        model.variants.push({ id: null, color_name: c.name, color_hex: c.hex, size: s, stock: 0, is_active: true });
        renderVariants();
      } }, `+ ${s}`)));
      // custom size
      const sizeIn = el('input', { class: 'input new-size-input', placeholder: 'مقاس مخصص (مثال: 2-3 سنوات)', style: { minHeight: '40px', padding: '7px 12px' } });
      const stockIn2 = el('input', { class: 'input', type: 'number', min: '0', placeholder: 'الكمية', style: { minHeight: '40px', padding: '7px 10px', width: '84px' }, inputmode: 'numeric' });
      const addSizeBtn = el('button', { type: 'button', class: 'btn xs', onclick: () => {
        const s = sizeIn.value.trim();
        if (!s) { setFieldError(sizeIn, 'أدخل المقاس'); return; }
        if (existingSizes.has(s)) { setFieldError(sizeIn, 'هذا المقاس موجود'); return; }
        const st = Math.max(0, Math.floor(Number(stockIn2.value) || 0));
        const draftRow = model.variants.find(v => v._colorDraft && v.color_name === c.name);
        if (draftRow) { model.variants = model.variants.filter(v => v !== draftRow); }
        model.variants.push({ id: null, color_name: c.name, color_hex: c.hex, size: s, stock: st, is_active: true });
        renderVariants();
      } }, 'إضافة المقاس');
      sizeIn.addEventListener('input', () => setFieldError(sizeIn, ''));
      sizeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addSizeBtn.click(); } });
      box.appendChild(el('div', { class: 'small muted' }, 'إضافة مقاسات سريعة:'));
      box.appendChild(quick);
      box.appendChild(el('div', { class: 'row wrap', style: { gap: '6px' } }, sizeIn, stockIn2, addSizeBtn));
      variantsWrap.appendChild(box);
    });
    const totalStock = model.variants.filter(v => v.size).reduce((s, v) => s + Number(v.stock || 0), 0);
    variantsWrap.appendChild(el('div', { class: 'small muted' }, `إجمالي المخزون: ${totalStock} قطعة · ${model.variants.filter(v => v.size).length} خيار (لون/مقاس)`));
  };
  renderVariants();

  // ---------- Build page ----------
  const activeSwitch = el('input', { type: 'checkbox', checked: model.is_active });
  activeSwitch.addEventListener('change', () => { model.is_active = activeSwitch.checked; });
  const featSwitch = el('input', { type: 'checkbox', checked: model.is_featured });
  featSwitch.addEventListener('change', () => { model.is_featured = featSwitch.checked; });
  const bestSwitch = el('input', { type: 'checkbox', checked: model.is_best_seller });
  bestSwitch.addEventListener('change', () => { model.is_best_seller = bestSwitch.checked; });

  const saveBtn = el('button', { class: 'btn', type: 'button' }, icon('check'), isNew ? 'حفظ ونشر' : 'حفظ التعديلات');
  const draftBtn = el('button', { class: 'btn ghost', type: 'button' }, icon('eyeOff'), 'حفظ كمسودة');

  root.append(
    topBanner,
    el('div', { class: 'card col gap-14' },
      el('h2', {}, 'البيانات الأساسية'),
      field('اسم المنتج *', nameIn),
      field('القسم *', el('div', { class: 'row' }, catSel, addCatBtn)),
      field('البراند (اختياري)', brandIn),
      field('وصف المنتج', descIn)),
    el('div', { class: 'card col gap-14' },
      el('h2', {}, 'السعر والخصم'),
      el('div', { class: 'grid2' },
        field(`السعر الحالي (${cur}) *`, priceIn),
        field('السعر قبل الخصم', compareIn, 'اتركه فارغاً إذا لم يكن هناك خصم')),
      el('div', { class: 'row' }, discHint)),
    el('div', { class: 'card col gap-14' },
      el('h2', {}, 'صور المنتج'),
      el('div', { class: 'small muted' }, 'أضف عدة صور واضحة. الصورة الأولى هي الصورة الرئيسية في التطبيق. اضغط على أي صورة أخرى لجعلها رئيسية.'),
      imgGrid,
      el('div', { class: 'hint' }, 'الصور المدعومة: JPG / PNG / WEBP. يتم ضغط الصور تلقائياً قبل الرفع إلى Supabase Storage.'),
      fileInput, camInput),
    el('div', { class: 'card col gap-14' },
      el('h2', {}, 'الألوان والمقاسات والمخزون'),
      el('div', { class: 'small muted' }, 'أضف لوناً لكل خيار، ثم مقاسات هذا اللون والكمية المتاحة لكل مقاس. لا يمكن للعميل طلب لون أو مقاس غير متوفر.'),
      variantsWrap,
      el('div', { class: 'divider' }),
      el('div', { class: 'color-form' },
        el('div', { class: 'grow' }, colorNameIn),
        colorHexIn, colorHexLbl, addColorBtn)),
    el('div', { class: 'card col gap-14' },
      el('h2', {}, 'النشر والعرض'),
      el('label', { class: 'switch' }, activeSwitch, el('span', { class: 'track' }), el('div', {}, el('div', { class: 'sw-label' }, 'منشور في تطبيق العملاء'), el('div', { class: 'tiny muted' }, 'سيظهر المنتج تلقائياً في التطبيق بدون إعادة بناء APK'))),
      el('label', { class: 'switch' }, featSwitch, el('span', { class: 'track' }), el('div', {}, el('div', { class: 'sw-label' }, 'منتج مميز'), el('div', { class: 'tiny muted' }, 'يظهر في قسم «المنتجات المقترحة»'))),
      el('label', { class: 'switch' }, bestSwitch, el('span', { class: 'track' }), el('div', {}, el('div', { class: 'sw-label' }, 'الأكثر مبيعًا'), el('div', { class: 'tiny muted' }, 'يظهر في قسم «الأكثر مبيعًا»')))),
    el('div', { class: 'row', style: { gap: '10px' } },
      existing ? el('button', { class: 'btn ghost', type: 'button', onclick: () => navigate(`/products/${existing.id}/preview`) }, icon('eye'), 'معاينة') : null,
      existing ? el('button', { class: 'btn danger-soft', type: 'button', onclick: () => deleteProduct(existing) }, icon('trash'), 'حذف') : null),
    el('div', { style: { height: '70px' } }),
    el('div', { class: 'sticky-actions' }, draftBtn, saveBtn)
  );

  async function deleteProduct(p) {
    confirmDialog({
      title: 'حذف المنتج نهائياً؟', message: `سيتم حذف «${p.name}» وجميع صوره ومقاساته. الطلبات السابقة تحتفظ ببيانات المنتج. لا يمكن التراجع.`, confirmText: 'حذف نهائي', danger: true,
      onConfirm: async () => {
        await sb.from('products').delete().eq('id', p.id).eq('store_id', store.id);
        toast('تم حذف المنتج', 'ok');
        navigate('/products');
      }
    });
  }

  function validate(publishing) {
    const errors = [];
    setFieldError(nameIn, ''); setFieldError(priceIn, ''); setFieldError(compareIn, ''); setFieldError(catSel, ''); setFieldError(imgGrid, '');
    if (nameIn.value.trim().length < 2) { setFieldError(nameIn, 'اسم المنتج مطلوب (حرفان على الأقل)'); errors.push(nameIn); }
    if (!catSel.value) { setFieldError(catSel, 'يرجى اختيار القسم'); errors.push(catSel); }
    const price = Number(priceIn.value);
    if (!priceIn.value || !isFinite(price) || price <= 0) { setFieldError(priceIn, 'السعر يجب أن يكون أكبر من صفر'); errors.push(priceIn); }
    const compare = compareIn.value === '' ? null : Number(compareIn.value);
    if (compare !== null && (!isFinite(compare) || compare <= price)) { setFieldError(compareIn, 'السعر قبل الخصم يجب أن يكون أعلى من السعر الحالي'); errors.push(compareIn); }
    const cleanVariants = model.variants.filter(v => v.size && !v._colorDraft);
    // remove draft color rows with no sizes
    model.variants = model.variants.filter(v => v.size || model.variants.some(x => x !== v && x.color_name === v.color_name && x.size));
    if (!cleanVariants.length) { toast('أضف لوناً ومقاساً واحداً على الأقل مع الكمية', 'warn'); errors.push(variantsWrap); }
    if (publishing && !model.images.length) { toast('أضف صورة واحدة على الأقل قبل النشر', 'warn'); setFieldError(imgGrid, 'أضف صورة واحدة على الأقل'); errors.push(imgGrid); }
    if (errors.length) {
      clear(topBanner).appendChild(banner('error', 'يرجى تصحيح الحقول المطلوبة الموضحة بالأحمر قبل الحفظ.'));
      errors[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    clear(topBanner);
    return true;
  }

  async function save(publish) {
    if (!validate(publish)) return;
    if (publish) model.is_active = true; else if (isNew) model.is_active = false;
    activeSwitch.checked = model.is_active;
    saveBtn.disabled = true; draftBtn.disabled = true;
    const oldSave = saveBtn.innerHTML, oldDraft = draftBtn.innerHTML;
    try {
      // 1. upload pending images first — a product is only saved with real Storage URLs
      const pending = model.images.filter(im => im.file);
      let uploaded = 0;
      for (let i = 0; i < model.images.length; i++) {
        const im = model.images[i];
        if (!im.file) continue;
        uploaded++;
        saveBtn.innerHTML = ''; saveBtn.append(el('span', { class: 'spinner' }), document.createTextNode(` رفع الصور ${uploaded}/${pending.length}…`));
        const blob = await compressImage(im.file, 1400, 0.86);
        const path = `${store.id}/products/${crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + i}.jpg`;
        await sb.uploadImage('product-images', path, blob);
        im.url = sb.publicUrl('product-images', path);
        URL.revokeObjectURL(im.preview); im.preview = null; delete im.file;
        renderImages();
      }
      saveBtn.innerHTML = ''; saveBtn.append(el('span', { class: 'spinner' }), document.createTextNode(' حفظ في قاعدة البيانات…'));
      // 2. product row
      const payload = {
        store_id: store.id,
        category_id: model.category_id,
        name: model.name.trim(),
        description: model.description.trim(),
        brand: model.brand.trim(),
        price: Number(model.price),
        compare_at_price: compareIn.value === '' ? null : Number(model.compare_at_price),
        is_active: model.is_active,
        is_featured: model.is_featured,
        is_best_seller: model.is_best_seller,
      };
      let productId = model.id;
      if (productId) {
        const rows = await sb.from('products').update(payload).eq('id', productId).eq('store_id', store.id).select('id');
        if (!Array.isArray(rows) || !rows.length) throw new Error('تعذر العثور على المنتج لتحديثه — ربما تم حذفه');
      } else {
        const rows = await sb.from('products').insert(payload).select('id');
        if (!Array.isArray(rows) || !rows.length) throw new Error('تعذر حفظ المنتج');
        productId = rows[0].id;
        model.id = productId;
      }
      // 3. images (replace full ordered list)
      await sb.from('product_images').delete().eq('product_id', productId).eq('store_id', store.id);
      const imgRows = model.images.filter(im => im.url).map((im, idx) => ({ product_id: productId, store_id: store.id, url: im.url, sort_order: idx }));
      if (imgRows.length) await sb.from('product_images').insert(imgRows);
      // 4. variants: upsert kept/new, delete removed
      const clean = model.variants.filter(v => v.size);
      const upRows = clean.map(v => {
        const row = { product_id: productId, store_id: store.id, color_name: v.color_name, color_hex: v.color_hex, size: v.size, stock: Math.max(0, Math.floor(Number(v.stock) || 0)), is_active: true };
        if (v.id) row.id = v.id;
        return row;
      });
      if (upRows.length) await sb.from('product_variants').upsert(upRows).select('id');
      const keepIds = new Set(upRows.filter(r => r.id).map(r => r.id));
      const toDelete = [...new Set([...model.removedVariantIds, ...originalVariantIds])].filter(id => !keepIds.has(id));
      if (toDelete.length) await sb.from('product_variants').delete().in('id', toDelete).eq('store_id', store.id);
      // 5. cleanup removed storage objects (best-effort)
      model.removedImageUrls.forEach(u => {
        const m = String(u).match(/\/storage\/v1\/object\/public\/product-images\/(.+)$/);
        if (m) sb.deleteObject('product-images', m[1]);
      });
      model.removedImageUrls = [];
      originalVariantIds.clear(); keepIds.forEach(i => originalVariantIds.add(i));
      clean.forEach(v => { v._colorDraft = false; });
      toast(publish ? 'تم حفظ المنتج ونشره في قاعدة البيانات — يظهر الآن في تطبيق العملاء' : 'تم حفظ المنتج كمسودة في قاعدة البيانات', 'ok');
      if (productId) { navigate(`/products/${productId}/preview`); }
    } catch (e) {
      clear(topBanner).appendChild(banner('error', 'تعذر حفظ المنتج: ' + (e.message || 'خطأ غير معروف') + ' — لم يتم نشر أي تغييرات، بياناتك في النموذج محفوظة.'));
      topBanner.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast('فشل الحفظ: ' + (e.message || ''), 'err');
      saveBtn.disabled = false; draftBtn.disabled = false;
      saveBtn.innerHTML = ''; saveBtn.append(icon('check'), document.createTextNode(isNew ? 'حفظ ونشر' : 'حفظ التعديلات'));
    }
  }
  saveBtn.addEventListener('click', () => save(true));
  draftBtn.addEventListener('click', () => save(false));
  return root;
}

// ---------- Add category modal (shared) ----------
export function openCategoryModal(onCreated, existing = null) {
  const nameIn = el('input', { class: 'input', placeholder: 'اسم القسم (مثال: عبايات)', value: existing?.name || '' });
  const iconSel = el('select', { class: 'input' });
  [['man', 'رجالي'], ['woman', 'حريمي'], ['child', 'أطفال'], ['shoe', 'أحذية'], ['watch', 'إكسسوارات'], ['category', 'عام']].forEach(([k, l]) => iconSel.appendChild(el('option', { value: k, selected: (existing?.icon || 'category') === k }, l)));
  const sortIn = el('input', { class: 'input', type: 'number', value: String(existing?.sort_order ?? ((state.categories.reduce((m, c) => Math.max(m, c.sort_order || 0), 0)) + 10)) });
  const err = el('div');
  const saveBtn = el('button', { class: 'btn', onclick: async () => {
    err.replaceChildren(); setFieldError(nameIn, '');
    const name = nameIn.value.trim();
    if (name.length < 1) { setFieldError(nameIn, 'يرجى إدخال اسم القسم'); return; }
    if (state.categories.some(c => c.name === name && c.id !== existing?.id)) { setFieldError(nameIn, 'يوجد قسم بنفس الاسم'); return; }
    saveBtn.disabled = true;
    try {
      let cat;
      if (existing) cat = (await sb.from('categories').update({ name, icon: iconSel.value, sort_order: Number(sortIn.value) || 0 }).eq('id', existing.id).eq('store_id', state.store.id).select('*'))[0];
      else cat = (await sb.from('categories').insert({ store_id: state.store.id, name, icon: iconSel.value, sort_order: Number(sortIn.value) || 0, is_active: true }).select('*'))[0];
      m.close();
      onCreated && await onCreated(cat);
    } catch (e) { err.appendChild(banner('error', e.message)); saveBtn.disabled = false; }
  } }, 'حفظ القسم');
  const m = openModal({ title: existing ? 'تعديل القسم' : 'قسم جديد', body: [err, field('اسم القسم *', nameIn), field('الأيقونة', iconSel), field('ترتيب العرض', sortIn)], actions: [el('button', { class: 'btn ghost', onclick: () => m.close() }, 'إلغاء'), saveBtn] });
  setTimeout(() => nameIn.focus(), 60);
}

// ============================================================ PREVIEW
route(/^\/products\/([^/]+)\/preview$/, async ({ params }) => {
  const store = state.store;
  if (!store) return banner('warn', 'اختر متجراً أولاً.');
  const id = params[0];
  setTopbar('معاينة المنتج', 'هكذا سيظهر المنتج في تطبيق العملاء', { back: () => navigate('/products/' + id) });
  setView(skeletonCards(2, 200));
  let p;
  try {
    const rows = await sb.from('products').select('*,product_images(id,url,sort_order),product_variants(id,color_name,color_hex,size,stock,is_active),categories(name)').eq('id', id).eq('store_id', store.id).limit(1);
    p = Array.isArray(rows) ? rows[0] : null;
  } catch (e) { return el('div', { class: 'card' }, banner('error', e.message)); }
  if (!p) return emptyState('box', 'المنتج غير موجود', '');
  const cur = currency();
  const images = (p.product_images || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const variants = (p.product_variants || []).filter(v => v.is_active !== false);
  const colors = []; variants.forEach(v => { if (!colors.some(c => c.name === v.color_name)) colors.push({ name: v.color_name, hex: v.color_hex }); });
  let selColor = colors[0]?.name || '';
  let selSize = '';
  let qty = 1;
  let imgIdx = 0;

  const statusBox = el('div', { class: 'col gap-8 mb-12' });
  const hero = el('div', { class: 'pv-hero' });
  const body = el('div', { class: 'pv-body' });
  const card = el('div', { class: 'pv-card' }, hero, body);

  const renderStatus = () => {
    clear(statusBox);
    if (p.is_active) statusBox.appendChild(banner('ok', 'هذا المنتج منشور في قاعدة البيانات ويظهر تلقائياً في تطبيق العملاء (بدون إعادة بناء التطبيق).'));
    else statusBox.appendChild(banner('warn', 'هذا المنتج مسودة غير منشورة — محفوظ في قاعدة البيانات لكنه لا يظهر للعملاء حتى تنشره.'));
  };
  const renderHero = () => {
    clear(hero);
    const im = images[imgIdx];
    if (im) hero.appendChild(el('img', { src: im.url, alt: p.name })); else hero.appendChild(el('div', { class: 'ph' }, icon('image')));
    const disc = discountPercent(p.price, p.compare_at_price);
    if (disc) hero.appendChild(el('span', { class: 'chip red pv-discount' }, `خصم ${disc}%`));
    if (images.length > 1) hero.appendChild(el('div', { class: 'pv-dots' }, ...images.map((_, i) => el('span', { class: i === imgIdx ? 'on' : '' }))));
    if (images.length > 1) {
      hero.addEventListener('click', () => { imgIdx = (imgIdx + 1) % images.length; renderHero(); });
    }
  };
  const renderBody = () => {
    clear(body);
    const sizes = variants.filter(v => v.color_name === selColor);
    if (!sizes.some(s => s.size === selSize && Number(s.stock) > 0)) selSize = sizes.find(s => Number(s.stock) > 0)?.size || '';
    const chosen = variants.find(v => v.color_name === selColor && v.size === selSize);
    const avail = chosen && Number(chosen.stock) > 0;
    const totalStock = variants.reduce((s, v) => s + Number(v.stock || 0), 0);
    const catName = p.categories?.name || (Array.isArray(p.categories) ? p.categories[0]?.name : '');
    body.append(
      el('div', { class: 'row gap-6 wrap' }, catName ? el('span', { class: 'chip outline' }, catName) : null, p.is_featured ? el('span', { class: 'chip gold' }, 'مميز') : null, p.is_best_seller ? el('span', { class: 'chip blue' }, 'الأكثر مبيعًا') : null, el('span', { class: `chip ${totalStock > 0 ? 'green' : 'red'}` }, totalStock > 0 ? `متوفر (${totalStock} قطعة)` : 'غير متوفر حالياً')),
      el('div', { class: 'pv-name' }, p.name),
      p.brand ? el('div', { class: 'small muted' }, p.brand) : null,
      el('div', { class: 'pv-price-row' },
        el('span', { class: 'pv-price' }, money(p.price, cur)),
        p.compare_at_price ? el('span', { class: 'pv-old' }, money(p.compare_at_price, cur)) : null,
        discountPercent(p.price, p.compare_at_price) ? el('span', { class: 'chip red' }, `وفّر ${money(Number(p.compare_at_price) - Number(p.price), cur)}`) : null),
      p.description ? el('p', { class: 'pv-desc' }, p.description) : null,
      colors.length ? el('div', { class: 'col gap-6' },
        el('div', { class: 'small bold' }, 'اختر اللون: ', el('span', { class: 'muted' }, selColor)),
        el('div', { class: 'pv-colors' }, ...colors.map(c => el('button', { class: `pv-color ${c.name === selColor ? 'on' : ''}`, style: { background: 'none', border: 'none', padding: 0 }, onclick: () => { selColor = c.name; selSize = ''; renderBody(); } },
          el('span', { class: 'c', style: { background: c.hex } }), el('span', {}, c.name))))) : null,
      sizes.length ? el('div', { class: 'col gap-6' },
        el('div', { class: 'small bold' }, 'اختر المقاس:'),
        el('div', { class: 'pv-sizes' }, ...sizes.map(s => el('button', { class: `pv-size ${s.size === selSize ? 'on' : ''} ${Number(s.stock) <= 0 ? 'off' : ''}`, style: { background: s.size === selSize ? 'var(--primary)' : 'transparent' }, disabled: Number(s.stock) <= 0, title: Number(s.stock) <= 0 ? 'غير متوفر' : `متوفر ${s.stock}`, onclick: () => { selSize = s.size; qty = 1; renderBody(); } }, s.size)))) : null,
      avail ? el('div', { class: 'row between' },
        el('div', { class: 'row' },
          el('button', { class: 'btn icon sm ghost', disabled: qty <= 1, onclick: () => { qty = Math.max(1, qty - 1); renderBody(); } }, icon('minus')),
          el('span', { class: 'bold', style: { minWidth: '24px', textAlign: 'center' } }, String(qty)),
          el('button', { class: 'btn icon sm ghost', disabled: qty >= Number(chosen.stock), onclick: () => { qty = Math.min(Number(chosen.stock), qty + 1); renderBody(); } }, icon('plus'))),
        el('span', { class: 'small muted' }, `المتاح ${chosen.stock} قطعة`)) : el('div', { class: 'pv-unavailable' }, totalStock === 0 ? 'هذا المنتج غير متوفر حالياً' : 'هذا الاختيار غير متوفر — اختر لوناً أو مقاساً آخر'),
      el('button', { class: 'pv-cta', style: { border: 'none', opacity: avail ? 1 : .5 }, onclick: () => toast('هذه معاينة فقط — العميل هو من يضيف المنتج إلى السلة من التطبيق', 'info') }, avail ? 'إضافة إلى السلة (معاينة)' : 'غير متاح للشراء'),
      el('div', { class: 'tiny muted center' }, 'معاينة داخل لوحة التحكم — الأسعار النهائية تُحسب داخل الخادم عند إنشاء الطلب'));
  };
  renderStatus(); renderHero(); renderBody();

  const publishNow = el('button', { class: 'btn success', onclick: async () => {
    publishNow.disabled = true;
    try {
      await sb.from('products').update({ is_active: !p.is_active }).eq('id', p.id).eq('store_id', store.id);
      p.is_active = !p.is_active;
      publishNow.textContent = p.is_active ? 'إخفاء من المتجر' : 'نشر الآن في المتجر';
      publishNow.className = 'btn ' + (p.is_active ? 'ghost' : 'success');
      toast(p.is_active ? 'تم نشر المنتج وأصبح ظاهراً في تطبيق العملاء' : 'تم إخفاء المنتج عن العملاء', 'ok');
      renderStatus();
    } catch (e) { toast(e.message || 'تعذر تحديث حالة النشر', 'err'); }
    publishNow.disabled = false;
  } }, p.is_active ? 'إخفاء من المتجر' : 'نشر الآن في المتجر');

  return el('div', { class: 'fade-in' },
    statusBox,
    el('div', { class: 'preview-note' }, icon('info'), el('div', {}, 'معاينة المنتج قبل/بعد النشر — الصور والأسعار والمقاسات المعروضة محفوظة فعلياً في قاعدة البيانات.')),
    card,
    el('div', { class: 'row mt-16', style: { maxWidth: '520px', margin: '16px auto 90px', gap: '10px' } },
      el('button', { class: 'btn ghost', onclick: () => navigate('/products/' + p.id) }, icon('edit'), 'تعديل المنتج'),
      publishNow));
});
