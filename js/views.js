import { addButton, backupSection, listPage } from './tools.js';
import { applyPrices, byName, letterOf, closeness, sameRoute, bcKey, money, parseLinks, parsePrices, validGtin, byPrice, categoryAr, classify, hash, packCount, saving, search, unitPrice } from './core.js';
import { get, put, query, textFile } from './db.js';
import { h } from './dom.js';
export const list = async k => (await get('user', k)) ?? [];
let all, groups, sharedLinks, pending = '', nameLang = 'en';
export const resetCatalog = () => { all = groups = null; };
const catalog = () => all ??= Promise.all([query(), textFile('prices').then(parsePrices)])
  .then(([rows, prices]) => applyPrices(rows, prices)).catch(e => { all = null; throw e; });
const byId = async id => (await catalog()).find(r => r.id === Number(id));
const BRAND_HUES = [212, 201, 141, 90]; // أزرق، سماوي، أخضر، ليموني من اللوجو
const hue = name => ({ style: `--h:${BRAND_HUES[hash(name) % BRAND_HUES.length]}` });
// فهرس المنتجات حسب مجموعة المواد الفعالة، يُبنى مرة واحدة
const groupKey = r => r.ings.join('+');
const byGroup = () => groups ??= catalog().then(rows => rows.reduce((map, x) => {
  if (!x.flag && x.ings.length) map.set(groupKey(x), [...(map.get(groupKey(x)) ?? []), x]);
  return map;
}, new Map()));
function altLink(r) {
  const link = h('a', { className: 'alt', href: '#a/' + r.id, hidden: true });
  if (r.ings.length && !r.flag) byGroup().then(map => {
    const count = (map.get(groupKey(r)) ?? []).filter(x => x.id !== r.id && sameRoute(r, x)).length;
    if (count) Object.assign(link, { textContent: `البدائل (${count})`, hidden: false });
  }).catch(e => console.warn(e));
  return link;
}
export function card(r, extra) {
  const cat = categoryAr(r.cat);
  return h('li', { className: 'card', ...hue(cat) }, h('a', { href: '#d/' + r.id }, h('div', {},
    r.ar && h('b', {}, r.ar), h('b', { className: 'en', dir: 'ltr' }, r.en),
    h('div', { className: 'row' }, h('span', { className: 'tag' }, `القسم: ${cat}`), h('small', {}, r.form), r.src && h('span', { className: 'tag' }, 'مصدر إضافي'), r.price && h('span', { className: 'price' }, money(r.price))),
    r.flag && h('small', { className: 'warn' }, 'تحذير: اسم السجل يشير إلى منتج غير قانوني أو ملغى'))), extra ?? altLink(r));
}
const cards = items => h('ul', { className: 'cards' }, items);
function paged(rows, render = card) {
  const ul = cards([]), more = h('button', { className: 'wide' }, 'عرض المزيد');
  const next = () => { ul.append(...rows.slice(ul.children.length, ul.children.length + 40).map(r => render(r))); more.hidden = ul.children.length >= rows.length; };
  more.onclick = next; next();
  return [ul, more];
}
const allLinks = async () => ({ ...await (sharedLinks ??= textFile('barcodes').then(parseLinks)), ...((await get('user', 'links')) ?? {}) });
export async function findByCode(code) {
  const hits = search(await catalog(), code).exact;
  if (hits.length) { pending = ''; return { hits }; }
  const link = Object.entries(await allLinks()).find(([c]) => bcKey(c) === bcKey(code))?.[1];
  const r = link && await byId(link.id);
  if (r && r.en === link.en) { pending = ''; return { hits: [r], linked: true }; }
  pending = code;
  return { hits: [] };
}
const unknown = code => h('p', { className: 'warn' }, `الباركود ${code} غير مسجل. ابحث عن الدواء بالاسم، ثم اضغط «اربط الباركود» في صفحته.`);
async function byCode(code) {
  const { hits, linked } = await findByCode(code);
  return hits.length ? [linked && h('p', { className: 'warn' }, 'تعرّفت عليه من ربط سابق. تأكد من الاسم.'), cards(hits.map(r => card(r)))] : [unknown(code)];
}
export async function scanResult(code) {
  const { hits, linked } = await findByCode(code);
  if (!hits.length) return [unknown(code), h('button', { onclick: () => { document.querySelector('.scanner > button').click(); document.querySelector('#q').focus(); } }, 'إغلاق الكاميرا والبحث')];
  return [linked && h('small', {}, 'من ربط سابق، تأكد من الاسم'), hits.length > 1 && h('p', {}, 'أكثر من منتج بهذا الباركود، تأكد من العبوة'),
    cards(hits.slice(0, 3).map(r => card(r, h('div', { className: 'row' }, altLink(r), addButton('cart', r.id), addButton('order', r.id)))))];
}
async function linking(r, rerender) {
  const local = (await get('user', 'links')) ?? {};
  const save = async links => { await put('user', 'links', links); rerender(); };
  return [pending && h('button', { className: 'wide', onclick: async () => {
    const note = validGtin(pending) ? '' : ' (تحذير: رقم التحقق غير صحيح)';
    if (!confirm(`ربط الباركود ${pending}${note} بـ «${r.ar || r.en}»؟`)) return;
    const code = pending; pending = '';
    await save({ ...local, [code]: { id: r.id, en: r.en } });
  } }, `اربط الباركود ${pending} بهذا الدواء`),
    Object.entries(local).filter(([, l]) => l.id === r.id).map(([c]) => h('button', { className: 'chip', onclick: () => { const rest = { ...local }; delete rest[c]; save(rest); } }, `إلغاء ربط ${c}`))];
}
function scrollToLetter(head, bar) {
  const offset = document.querySelector('header').offsetHeight + bar.offsetHeight + 6;
  scrollTo({ top: head.getBoundingClientRect().top + scrollY - offset, behavior: 'smooth' });
}
// قائمة واحدة مرتبة أبجديًا بكل البدائل المباشرة (دون تقسيم صفحات حتى يعمل القفز بالحرف)
function alphabetical(base, rows) {
  const order = byName(nameLang), dir = nameLang === 'en' ? 'ltr' : 'rtl';
  const found = rows.map(x => [x, classify(base, x)]).filter(x => x[1]).sort((a, b) => order(a[0], b[0]));
  const direct = found.filter(x => x[1].level !== 'related'), related = found.filter(x => x[1].level === 'related');
  const letters = new Map();
  for (const item of direct) { const key = letterOf(item[0], nameLang); letters.set(key, [...(letters.get(key) ?? []), item]); }
  const bar = h('div', { className: 'letters', dir });
  const sections = [...letters].map(([letter, items]) => {
    const head = h('h3', { className: 'letter', dir }, letter);
    bar.append(h('button', { onclick: () => scrollToLetter(head, bar) }, letter));
    return h('div', {}, head, cards(items.map(x => alternative(base, x[1].level)(x))));
  });
  return [direct.length > 0 && h('div', {}, h('p', {}, `${direct.length} بديل بنفس المادة الفعالة`), bar, sections),
    related.length > 0 && h('details', {}, h('summary', {}, `${LEVELS.related}: ${related.length}`), ...paged(related, alternative(base, 'related')))];
}
function filtered(r, rows, mode = 'close') {
  const box = h('div'), on = new Set();
  const FILTERS = [['نفس الشكل', x => !!r.form && x.form === r.form], ['نفس الشركة', x => !!r.co && x.co === r.co]];
  const toggle = (label, pressed, action) => h('button', { className: 'chip', ariaPressed: String(pressed), onclick: action }, label);
  const sorting = h('div'), narrowing = h('div');
  const draw = () => {
    sorting.replaceChildren(toggle('أبجدي', mode === 'name', () => { mode = 'name'; draw(); }), toggle('الأقرب ثم الأرخص', mode === 'close', () => { mode = 'close'; draw(); }),
      ...(mode === 'name' ? [toggle(nameLang === 'en' ? 'A–Z' : 'أ–ي', false, () => { nameLang = nameLang === 'en' ? 'ar' : 'en'; draw(); })] : []));
    narrowing.replaceChildren(...FILTERS.map(([n]) => toggle(n, on.has(n), () => { on.has(n) ? on.delete(n) : on.add(n); draw(); })));
    const subset = rows.filter(x => FILTERS.every(([n, f]) => !on.has(n) || f(x)));
    const found = (mode === 'name' ? alphabetical(r, subset) : alternatives(r, subset)).filter(Boolean);
    box.replaceChildren(...(found.length ? found : [h('p', {}, 'لا توجد بدائل بهذا الفلتر.')]));
  };
  draw();
  return [sorting, narrowing, h('small', {}, '✓ متطابق · ≠ مختلف · ؟ غير معروف'), box];
}
async function alternativesPage(id) {
  const r = await byId(id);
  if (!r) return [h('p', {}, 'هذا المنتج غير موجود في البيانات الحالية.')];
  return [h('h2', {}, 'البدائل بنفس المادة الفعالة'), cards([card(r, h('small', {}, 'الصنف الذي بحثت عنه'))]),
    h('p', {}, r.ings.map(i => h('span', { className: 'chip', dir: 'ltr' }, i))), h('p', { className: 'warn' }, DISCLAIMER), filtered(r, await catalog(), 'name')];
}
const morePage = () => [h('h2', {}, 'المزيد'), h('a', { className: 'chip', href: '#fav' }, 'المحفوظات'), h('a', { className: 'chip', href: '#about' }, 'مصدر البيانات'), backupSection()];
async function home(q, { onRecent }) {
  if (q.trim()) {
    if (/^\d{8,14}$/.test(q.trim())) return byCode(q.trim());
    const { exact, similar } = search(await catalog(), q);
    const none = 'لا توجد نتيجة مطابقة تمامًا.';
    return [h('p', {}, exact.length ? `${exact.length} نتيجة` : none), paged(exact),
      similar.length > 0 && [h('h2', {}, 'أسماء متشابهة'), h('p', { className: 'warn' }, 'ليست مطابقة لما كتبت. تحقق من الاسم جيدًا، فالأدوية المتشابهة قد تختلف تمامًا.'), paged(similar)]];
  }
  const recent = await list('recent');
  return [h('p', { className: 'hint' }, 'اكتب اسم الدواء أو امسح الباركود ليظهر قسمه وسعره وبدائله.'),
    recent.length > 0 && [h('h2', {}, 'آخر عمليات البحث'), h('div', {}, recent.map(t => h('button', { className: 'chip', onclick: () => onRecent(t) }, t)))]];
}
async function category(name) {
  const rows = (await catalog()).filter(r => categoryAr(r.cat) === name).sort((a, b) => a.en.localeCompare(b.en));
  return [h('h2', {}, `${name} (${rows.length})`), paged(rows)];
}
async function ingredient(name) {
  const rows = (await catalog()).filter(r => r.ings.includes(name)).sort(byPrice), box = h('div');
  const show = form => box.replaceChildren(...[['مادة واحدة', 1], ['مركبة', 2]].map(([title, kind]) => {
    const g = rows.filter(r => (!form || r.form === form) && (r.ings.length === 1) === (kind === 1));
    return h('details', { open: true }, h('summary', {}, `${title}: ${g.length}`), ...paged(g));
  }));
  show('');
  return [h('h2', { dir: 'auto' }, name), h('select', { ariaLabel: 'الشكل الدوائي', onchange: e => show(e.target.value) },
    h('option', { value: '' }, 'كل الأشكال'), [...new Set(rows.map(r => r.form).filter(Boolean))].map(f => h('option', {}, f))), box];
}
const DISCLAIMER = '⚠ للمقارنة فقط، وليست قابلة للاستبدال تلقائيًا. راجع الصيدلي أو الطبيب.';
const MARKS = { same: ['✓', 'متطابق'], diff: ['≠', 'مختلف'], unknown: ['؟', 'غير معروف'] };
const checkBadges = checks => h('div', { className: 'checks' }, checks.map(({ label, state, y }) =>
  h('span', { className: `chk ${state}`, title: `${label}: ${MARKS[state][1]}` }, `${MARKS[state][0]} ${label}${state === 'diff' && y ? `: ${y}` : ''}`)));
const LEVELS = { strong: 'تطابق قوي (حسب المستخرج من الاسم)', partial: 'تطابق جزئي', related: 'منتجات ذات صلة، وليست بدائل مباشرة' };
const section = (title, ...kids) => h('section', {}, h('h3', {}, title), ...kids);
function alternative(base, level) {
  return ([r, c]) => {
    const pct = level === 'strong' && saving(base, r), unit = unitPrice(r);
    return card(r, h('div', { className: 'extra' }, level !== 'related' && h('span', { className: `chk ${level === 'strong' ? 'same' : 'unknown'}` }, level === 'strong' ? 'تطابق قوي' : 'تطابق جزئي'), pct && h('span', { className: 'ok' }, `أوفر ${pct}% للوحدة`), unit && h('small', {}, `الوحدة ${money(unit)}`),
      c.checks ? checkBadges(c.checks) : h('small', {}, c.why.join(' ')), h('a', { className: 'chip', href: `#x/${base.id}/${r.id}` }, 'قارن')));
  };
}
function alternatives(r, rows) {
  const found = rows.map(x => [x, classify(r, x)]).filter(x => x[1]).sort((a, b) => closeness(r, b[0]) - closeness(r, a[0]) || byPrice(a[0], b[0]));
  return Object.entries(LEVELS).map(([level, title]) => {
    const g = found.filter(x => x[1].level === level);
    if (!g.length) return false;
    const row = alternative(r, level);
    return h('details', { open: level !== 'related' }, h('summary', {}, `${title}: ${g.length}`), ...paged(g, row));
  });
}
async function details(id, { rerender }) {
  const r = await byId(id);
  if (!r) return [h('p', {}, 'هذا المنتج غير موجود في البيانات الحالية.')];
  const rows = await catalog(), favs = await list('fav');
  const link = await linking(r, rerender);
  const fav = favs.includes(r.id), cat = categoryAr(r.cat), unit = unitPrice(r), note = h('small', { role: 'status' });
  const compare = async () => {
    const pick = [...(await list('cmp')).filter(x => x !== r.id), r.id].slice(-2);
    await put('user', 'cmp', pick);
    pick.length === 2 ? location.hash = '#x' : note.textContent = 'أُضيف. افتح دواءً آخر وأضفه للمقارنة.';
  };
  return [
    h('div', { className: 'hero', ...hue(cat) }, h('h2', {}, r.ar || r.en), h('p', { className: 'en', dir: 'ltr' }, r.en),
      h('div', { className: 'row' }, h('a', { className: 'tag', href: '#c/' + encodeURIComponent(cat) }, `القسم: ${cat}`), r.price && h('span', { className: 'price big' }, money(r.price))),
      h('small', {}, [unit && `سعر الوحدة ${money(unit)} (${packCount(r)} في العبوة)`, r.priceDate ? `السعر بتاريخ ${r.priceDate}` : r.src ? 'السعر من مصدر إضافي وقد يكون قديمًا' : 'تاريخ السعر غير متاح'].filter(Boolean).join('، ')),
      altLink(r), note),
    link,
    r.flag && h('p', { className: 'warn' }, 'اسم السجل يشير إلى منتج غير قانوني أو ملغى.'),
    section('المادة الفعالة', r.ings.length ? r.ings.map(i => h('a', { className: 'chip', dir: 'ltr', href: '#i/' + encodeURIComponent(i) }, i)) : h('p', {}, 'غير متوفرة')),
    section('التركيز والشكل', h('div', { className: 'tiles' }, [['التركيز', r.strength], ['الشكل', r.form], ['طريق الإعطاء', r.route], ['التحرر', r.release]].map(([k, v]) => h('div', {}, h('small', {}, k), h('b', {}, v || 'غير معروف')))),
      h('small', {}, 'مستخرجة آليًا من اسم المنتج.')),
    section('معلومات إضافية', h('dl', {}, [['الشركة', r.co], ['التصنيف في المصدر', r.cat], ['الاستخدامات', r.uses], ['الباركود', r.bc && r.bc + (r.bcOk ? '' : ' (غير صالح)')], ['السعر السابق', r.old && money(r.old)], ['المصدر', r.src && `${r.src} (إضافي غير موثق)`], ['رقم السجل', r.id]]
      .filter(f => f[1]).map(([k, v]) => [h('dt', {}, k), h('dd', { dir: 'auto' }, v)])), h('a', { className: 'chip', target: '_blank', rel: 'noopener noreferrer', href: 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(`${r.ar} ${r.en}`) }, 'صور العلبة على Google')),
    h('p', { className: 'warn' }, DISCLAIMER),
    section('البدائل', filtered(r, rows)),
    h('div', { className: 'actions' }, h('button', { onclick: async () => { await put('user', 'fav', fav ? favs.filter(x => x !== r.id) : [r.id, ...favs]); rerender(); } }, fav ? '★ مفضلة' : '☆ مفضلة'),
      h('button', { onclick: compare }, 'مقارنة'), addButton('cart', r.id), addButton('order', r.id))];
}
async function compare(args) {
  const ids = args.length === 2 ? args : await list('cmp');
  const [a, b] = await Promise.all([ids[0], ids[1]].map(x => x && byId(x)));
  if (!a || !b) return [h('h2', {}, 'المقارنة'), h('p', {}, 'اختر دواءين: افتح صفحة كل دواء واضغط «أضف للمقارنة».'), a && cards([card(a)])];
  const verdict = classify(a, b);
  const fields = [['الاسم', r => r.ar || r.en], ['السعر', r => r.price && money(r.price)], ['سعر الوحدة', r => unitPrice(r) && money(unitPrice(r))], ['المادة الفعالة', r => r.ings.join(' + ')],
    ['التركيز', r => r.strength], ['الشكل', r => r.form], ['الطريق', r => r.route], ['التحرر', r => r.release], ['التصنيف', r => categoryAr(r.cat)], ['الشركة', r => r.co]];
  return [h('h2', {}, 'المقارنة'), h('p', { className: 'tag' }, verdict ? LEVELS[verdict.level] : 'لا توجد صلة بديلة مثبتة بينهما'),
    h('table', {}, fields.map(([k, f]) => { const x = f(a) || 'غير معروف', y = f(b) || 'غير معروف'; return h('tr', { className: x === y ? '' : 'diff' }, h('th', {}, k), h('td', { dir: 'auto' }, x), h('td', { dir: 'auto' }, y)); })),
    h('p', { className: 'warn' }, DISCLAIMER), h('button', { className: 'wide', onclick: async () => { await put('user', 'cmp', []); location.hash = ''; } }, 'مسح المقارنة')];
}
async function saved(_, { rerender, onRecent }) {
  const rows = (await Promise.all((await list('fav')).map(byId))).filter(Boolean);
  return [h('h2', {}, 'المفضلة'), rows.length ? cards(rows.map(r => card(r))) : h('p', {}, 'أضف دواء من صفحة تفاصيله.'), h('h2', {}, 'عمليات البحث الأخيرة'),
    (await list('recent')).map(t => h('button', { className: 'chip', onclick: () => onRecent(t) }, t)),
    h('button', { className: 'wide', onclick: async () => { await put('user', 'recent', []); rerender(); } }, 'مسح السجل')];
}
async function about() {
  const m = (await get('meta', 'active'))?.manifest;
  return [h('h2', {}, 'مصدر البيانات'), h('p', {}, 'Egyptian Drug Database (eg-drugs) — Mahmoud Mohamed، رخصة CC BY 4.0، مع تعديلات تطبيع. البيانات غير موثقة من هيئة الدواء المصرية.'),
    h('a', { href: 'https://github.com/mahmoudfalous/eg-drugs' }, 'github.com/mahmoudfalous/eg-drugs'), h('p', {}, 'وأصناف إضافية من egyptian-drug-database (رخصة CC0)، غير موثقة.'), h('p', {}, 'الخط: Cairo، رخصة SIL OFL.'),
    m && h('p', { dir: 'ltr' }, `${m.count} records, revision ${m.source_revision.slice(0, 7)}, imported ${m.imported_at.slice(0, 10)}`)];
}
export const route = (name, args, q, app) => ({
  d: () => details(args[0], app), c: () => category(args[0]), i: () => ingredient(args[0]), x: () => compare(args),
  fav: () => saved(null, app), about, m: morePage, a: () => alternativesPage(args[0]), l: () => listPage(args[0] === 'order' ? 'order' : 'cart', byId, app.rerender) })[name]?.() ?? home(q, app);
export { catalog };
