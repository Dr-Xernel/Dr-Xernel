// السلة والنواقص والنسخ الاحتياطي
import { csv, duplicates, linksCsv, money, parseLinks, today } from './core.js';
import { entries, get, put } from './db.js';
import { h } from './dom.js';
const stored = async (k, empty = []) => (await get('user', k)) ?? empty;
const NAMES = { cart: 'السلة', order: 'النواقص' };
// كل تغيير في القوائم يمر من هنا ليتحدث عدّاد الشريط السفلي
async function saveList(name, items) { await put('user', name, items); dispatchEvent(new Event('lists')); }
export async function addTo(name, id, step = 1) {
  const items = await stored(name), found = items.find(x => x.id === id);
  if (found) found.qty += step; else items.push({ id, qty: step });
  await saveList(name, items.filter(x => x.qty > 0));
}
export const addButton = (name, id) => h('button', { onclick: async e => { await addTo(name, id); e.target.textContent = '✓ أُضيف'; } }, `+ ${NAMES[name]}`);
export async function listPage(name, byId, rerender) {
  const items = (await Promise.all((await stored(name)).map(async x => ({ ...x, r: await byId(x.id) })))).filter(x => x.r);
  const title = h('h2', {}, NAMES[name]);
  if (!items.length) return [title, h('p', {}, 'القائمة فارغة. أضف من صفحة الدواء أو أثناء المسح.')];
  const change = (id, step) => async () => { await addTo(name, id, step); rerender(); };
  const rows = items.map(({ r, qty }) => h('li', { className: 'card' }, h('a', { href: '#d/' + r.id }, r.ar || r.en), name === 'order' && h('a', { className: 'chip', href: '#a/' + r.id }, 'البدائل المتاحة'), h('div', { className: 'row' },
    h('button', { onclick: change(r.id, -1), ariaLabel: 'إنقاص' }, '−'), h('b', {}, qty), h('button', { onclick: change(r.id, 1), ariaLabel: 'زيادة' }, '+'),
    h('button', { onclick: change(r.id, -qty) }, 'حذف'), r.price && h('span', { className: 'price' }, money(r.price * qty)))));
  const text = [`${name === 'order' ? 'طلبية نواقص' : 'قائمة أدوية'} - ${today()}`, ...items.map(({ r, qty }, i) => `${i + 1}) ${r.ar || r.en} (${r.en}) × ${qty}`)].join('\n');
  const total = items.reduce((s, { r, qty }) => s + (r.price ?? 0) * qty, 0), unpriced = items.filter(x => !x.r.price).length;
  return [title, exportBar(name, () => [['الاسم', 'English', 'الكمية', 'السعر'], ...items.map(({ r, qty }) => [r.ar, r.en, qty, r.price])]), name === 'cart' && [h('p', { className: 'price big' }, `الإجمالي ${money(total)}`), unpriced > 0 && h('p', { className: 'warn' }, `${unpriced} صنف بلا سعر ولم يدخل في الإجمالي.`),
    duplicates(items.map(x => x.r)).map(([i, names]) => h('p', { className: 'warn' }, `تنبيه: المادة ${i} مكررة في: ${names.join('، ')}`)), h('small', {}, 'التنبيه للمواد المتكررة فقط، ولا يشمل التداخلات الدوائية.')],
    h('ul', { className: 'cards' }, rows),
    h('a', { className: 'whatsapp', target: '_blank', rel: 'noopener noreferrer', href: 'https://wa.me/?text=' + encodeURIComponent(text) }, 'إرسال على واتساب'),
    h('button', { className: 'wide', onclick: async () => { await saveList(name, []); rerender(); } }, 'تفريغ القائمة')];
}
export const exportBar = (name, table) => h('div', { className: 'row export' },
  h('button', { onclick: () => saveFile(`${name}-${today()}.csv`, csv(table()), 'text/csv;charset=utf-8') }, 'تصدير Excel'),
  h('button', { onclick: () => print() }, 'طباعة / PDF'));
function saveFile(name, text, type) {
  const a = h('a', { download: name, href: URL.createObjectURL(new Blob([text], { type })) });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const BACKED = /^(fav|links|cart|order)$/;
async function restore(file) {
  const text = await file.text();
  if (file.name.endsWith('.csv')) {
    const links = parseLinks(text);
    if (!Object.keys(links).length) throw new Error('لا توجد روابط صالحة');
    return put('user', 'links', { ...(await stored('links', {})), ...links });
  }
  const { app, data } = JSON.parse(text);
  if (app !== 'dr-xernel' || !data) throw new Error('ليس نسخة احتياطية');
  for (const [k, v] of Object.entries(data)) {
    if (k === 'links') await put('user', k, { ...(await stored(k, {})), ...parseLinks(linksCsv(v)) });
    else if (k === 'fav' && Array.isArray(v)) await put('user', k, [...new Set([...await stored(k), ...v.filter(Number.isInteger)])]);
    else if ((k === 'cart' || k === 'order') && Array.isArray(v)) await saveList(k, v.filter(x => Number.isInteger(x?.id) && x.qty > 0));
  }
}
export function backupSection() {
  const msg = h('p', { role: 'status' });
  const exportAll = async () => saveFile(`dr-xernel-backup-${today()}.json`, JSON.stringify({ app: 'dr-xernel', data: Object.fromEntries((await entries()).filter(([k]) => BACKED.test(k))) }), 'application/json');
  const input = h('input', { type: 'file', accept: '.json,.csv', onchange: async () => {
    try { await restore(input.files[0]); msg.textContent = 'تمت الاستعادة.'; }
    catch (e) { console.error(e); msg.textContent = 'تعذرت الاستعادة: الملف غير صالح.'; }
  } });
  return [h('h2', {}, 'النسخ الاحتياطي'), h('button', { className: 'wide', onclick: exportAll }, 'تنزيل نسخة احتياطية'),
    h('button', { className: 'wide', onclick: async () => saveFile('barcodes.csv', linksCsv(await stored('links', {})), 'text/csv') }, 'تصدير روابط الباركود'),
    h('label', {}, 'استعادة نسخة أو استيراد روابط: ', input), msg];
}
