import { recordTokens } from './core.js';
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = t => new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
let dbp;
function open() {
  return dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open('dr-xernel', 2);
    r.onupgradeneeded = e => {
      const db = r.result;
      if (e.oldVersion < 1) {
        for (const n of ['meds_a', 'meds_b']) db.createObjectStore(n, { keyPath: 'id' });
        db.createObjectStore('meta'); db.createObjectStore('user');
        return;
      }
      // v2: حذف فهارس لم تعد مستخدمة، وتبقى البيانات والمفضلة كما هي
      for (const n of ['meds_a', 'meds_b']) { const s = r.transaction.objectStore(n); [...s.indexNames].forEach(i => s.deleteIndex(i)); }
    };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
    r.onerror = () => no(r.error);
  });
}
const store = async (n, mode = 'readonly') => (await open()).transaction(n, mode).objectStore(n);
export const get = async (s, k) => req((await store(s)).get(k));
export async function put(s, k, v) { const o = await store(s, 'readwrite'); o.put(v, k); await done(o.transaction); }
export const active = () => get('meta', 'active');
export async function query() {
  const a = await active();
  return a ? req((await store(a.slot)).getAll()) : [];
}
async function download(url) {
  const res = await fetch(url, { cache: 'no-store' }).catch(() => { throw new Error(`تعذر الاتصال لتنزيل ${url}`); });
  if (!res.ok) throw new Error(`تعذر تنزيل ${url} (${res.status})`);
  return res.arrayBuffer();
}
// استيراد إلى المخزن غير النشط، ثم التفعيل بعد التحقق فقط
async function importData(progress) {
  const manifest = JSON.parse(new TextDecoder().decode(await download('data/manifest.json')));
  const cur = await active();
  if (cur?.manifest.version === manifest.version) return manifest;
  if (!crypto.subtle) throw new Error('يلزم رابط https لتحميل قاعدة البيانات');
  const buf = await download('data/medicines.json');
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (hash !== manifest.sha256) throw new Error('البصمة غير مطابقة؛ لم يتم تغيير البيانات الحالية');
  const rows = JSON.parse(new TextDecoder().decode(buf));
  if (rows.length !== manifest.count) throw new Error('عدد السجلات غير مطابق');
  const slot = cur?.slot === 'meds_a' ? 'meds_b' : 'meds_a';
  let s = await store(slot, 'readwrite'); s.clear(); await done(s.transaction);
  for (let i = 0; i < rows.length; i += 1000) {
    s = await store(slot, 'readwrite');
    for (const r of rows.slice(i, i + 1000)) s.put({ ...r, tok: recordTokens(r) });
    await done(s.transaction); progress(Math.min(i + 1000, rows.length), rows.length);
  }
  if (await req((await store(slot)).count()) !== manifest.count) throw new Error('فشل التحقق بعد الاستيراد');
  await put('meta', 'active', { slot, manifest });
  return manifest;
}
export const update = progress => navigator.locks ? navigator.locks.request('xernel-update', () => importData(progress)) : importData(progress);
// ملفات CSV اليدوية: من الشبكة أولًا، ثم آخر نسخة محفوظة
export async function textFile(name) {
  try {
    const text = new TextDecoder().decode(await download(`data/${name}.csv`));
    await put('meta', name, text);
    return text;
  } catch (e) { console.warn(e); return (await get('meta', name)) ?? ''; }
}
export async function entries() {
  const s = await store('user'), [keys, values] = await Promise.all([req(s.getAllKeys()), req(s.getAll())]);
  return keys.map((k, i) => [k, values[i]]);
}
