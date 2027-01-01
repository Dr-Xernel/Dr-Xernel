// منطق نقي مشترك بين التطبيق وسكربت الاستيراد والاختبارات
export const norm = s => String(s ?? '').toLowerCase()
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[^\p{L}\p{N}%.]+/gu, ' ').trim();
export const tokens = s => [...new Set(norm(s).split(/[ .]+/).filter(t => t.length > 1))];
export const recordTokens = r => tokens([r.en, r.ar, ...r.ings].join(' '));
// التصنيف العربي من وصف المصدر الإنجليزي؛ الترتيب مهم (الأخص أولًا)
const CATEGORIES = [
  ['سكر', /diabet|insulin|glycemic/], ['ضغط', /antihypertens/], ['مدر للبول', /diuretic/], ['دهون وكوليسترول', /lipid|statin|cholesterol/], ['سيولة الدم', /anticoag|antiplat|thrombo/],
  ['قلب ودورة دموية', /ischemic|arrhythm|angina|vasodilat|cardi|heart|vascular/], ['ربو وصدر', /asthma|bronchodilat/], ['كحة', /cough|mucolytic|expectorant|tussive/], ['برد', /\bcold\b/],
  ['مسالك بولية', /urin|prostat|\buti\b/], ['كبد', /liver|hepat|jaundice/], ['باطنة', /peptic|ulcer|antacid|\bgit\b|laxative|diarr|emetic|flatul|digest|bowel|antispasmodic|ha?emorr/],
  ['حساسية', /anti-?histamine|anti-?allerg/], ['مضاد حيوي', /antibiotic|penicillin|cephalosporin|aminoglycoside/], ['فطريات', /antifung/], ['فيروسات', /antiviral/], ['طفيليات', /helmint|protozoal|scabi|pedicul/],
  ['عظام ومفاصل', /rheumat|arthritis|osteopor|chondro/], ['نقرس', /gout|uric/], ['باسط عضلات', /muscle relaxant/], ['كورتيزون', /glucocorticoid|corticosteroid/], ['مسكنات', /analgesic|nsaid|antipyretic|anti-inflammatory/],
  ['صرع وأعصاب', /epilep|parkinson|alzheimer|neuro|migraine|cerebral|nootropic|cholinesterase|dopamine/], ['نفسية', /psychiatr|depress|psychotic|anxiolytic|attention-deficit/], ['نوم', /sleep/], ['تخدير', /ana?esthe/], ['أورام', /neoplas|cancer/], ['مناعة', /immun/], ['تطعيمات', /vaccine/],
  ['عيون', /glaucoma|eye lubricant|ophthal/], ['أنف', /nasal|decongest/], ['فم وأسنان', /oral care|mouth|dental|tooth/], ['نساء', /vaginal|contracept|lactagogue/], ['صحة الرجل', /erectil|for men/], ['غدة درقية', /thyroid/],
  ['أنيميا', /\biron\b|ana?emia|erythropoie/], ['تخسيس', /weight/], ['ألبان وأغذية', /milk|drinks|sweetener/], ['فيتامينات ومكملات', /vitamin|supplement|omega|calcium|zinc|antioxidant/],
  ['محاليل', /solution|saline|ringer/], ['التهاب الحلق', /sore throat/], ['العناية بالطفل', /baby/], ['مساج', /massage/], ['مطهرات', /antiseptic|disinfect/], ['بشرة وشعر', /skin|hair|sun ?block|whiten|moistur|acne|scar|soap|firming|soothing|healing|diaper|psoria|contour|topical/]];
export const categoryAr = cat => !cat ? 'غير مصنف' : CATEGORIES.find(([, re]) => re.test(cat.toLowerCase()))?.[0] ?? 'أخرى';
export const ingredients = s => String(s ?? '').toLowerCase().split('+').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).sort();

const w = p => new RegExp(`(?<![a-z])(?:${p})(?![a-z])`);
// الترتيب مهم: الأخص أولاً
const FORMS = [
  [/(?<![a-z])vag/, 'مستحضر مهبلي', 'مهبلي'], [/\beye\b.*\bear\b|\bear\b.*\beye\b/, 'قطرة عين/أذن', null],
  [/\beye\b.*(oint|gel)/, 'مرهم/جل عين', 'للعين'], [/\beye\b.*drop/, 'قطرة عين', 'للعين'], [/\bear\b.*drop/, 'قطرة أذن', 'للأذن'],
  [/(nasal|nose).*spray/, 'بخاخ أنف', 'أنفي'], [/(nasal|nose).*drop/, 'نقط أنف', 'أنفي'],
  [/inhal.*cap/, 'كبسول استنشاق', 'استنشاق'], [/nebul|respirat/, 'محلول استنشاق', 'استنشاق'], [/inhaler/, 'بخاخ استنشاق', 'استنشاق'], [/inhal/, null, 'استنشاق'],
  [w('supp|suppository|suppositories'), 'لبوس', 'شرجي'], [/chewable|chew\.? ?tab/, 'أقراص مضغ', 'فموي'],
  [/orodisp|orally dis|o\.d\.t/, 'أقراص تذوب بالفم', 'فموي'], [/subling|s\.l\./, 'أقراص تحت اللسان', 'تحت اللسان'],
  [/(?<![a-z])eff/, 'فوار', 'فموي'], [w('tabs?|tablets?'), 'أقراص', 'فموي'], [w('caps?|capsules?'), 'كبسول', 'فموي'],
  [/oral.*amp|amp.*oral|drink.*amp/, 'أمبول شرب', 'فموي'], [w('vials?'), 'فيال', null], [w('amps?|ampoules?|ampules?'), 'أمبول', null],
  [w('inj|injection|inf|infusion|syringes?|pens?'), 'حقن', null], [/syrup/, 'شراب', 'فموي'], [w('susp|suspension'), 'معلق', 'فموي'],
  [/oral drops/, 'نقط فموية', 'فموي'], [/oral gel/, 'جل فموي', 'فموي'], [/cream/, 'كريم', 'موضعي'],
  [w('oint|ointment'), 'مرهم', 'موضعي'], [w('gel'), 'جل', null], [/sachet/, 'أكياس', null]];
export const formOf = name => { const f = FORMS.find(([re]) => re.test(name.toLowerCase())); return { form: f?.[1] ?? null, route: f?.[2] ?? null }; };
export const releaseOf = name => {
  const n = name.toLowerCase();
  if (/enteric|gastro.?resist|delayed|(?<![a-z])(e\.c|dr(?![a-z]))/.test(n)) return 'مؤخر التحرر';
  return w('sr|xr|er|mr|cr|xl|retard|extended|sustained|prolonged|modified|slow').test(n) ? 'معدل التحرر' : null;
};
// التركيز يُستخرج فقط لمادة واحدة وقيمة واحدة غير ملتبسة؛ غير ذلك = غير معروف
export function strengthOf(name, ings, form) {
  if (ings.length !== 1 || /[,&/]| and /.test(ings[0])) return null;
  const s = name.toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').replace(/i\.u\.?/g, 'iu');
  if (/\d\s*\/\s*\d+(\.\d+)?\s*(mg|mcg|iu|%)/.test(s)) return null;
  const m = [...s.matchAll(/\d+(?:\.\d+)?\s*(?:mcg|mg|iu|%)(?![a-z])(?:\s*\/\s*\d*(?:\.\d+)?\s*ml)?/g)];
  const v = m.length === 1 ? m[0][0].replace(/\s/g, '') : null;
  const liquid = ['شراب', 'معلق', 'نقط فموية'].includes(form);
  return v && liquid && !/[/%]/.test(v) ? null : v;
}
export function toRecord(r) {
  const en = String(r.name ?? '').trim(), ings = ingredients(r.active), f = formOf(en), price = v => Number(v) > 0 ? Number(v) : null;
  return { id: Number(r.id), en, ar: String(r.arabic ?? '').trim(), ings, co: r.company || null, price: price(r.price), old: price(r.oldprice),
    bc: r.barcode || null, bcOk: r.barcode_valid === '1', cat: r.description || null, uses: r.uses || null,
    ...f, release: releaseOf(en), strength: strengthOf(en, ings, f.form), flag: /illegal|cancel/i.test(en) };
}
export const sameRoute = (a, b) => !a.route || !b.route || a.route === b.route;
// درجة القرب: التركيز أهم من الشكل، والشكل أهم من الطريق
export const closeness = (a, b) => ['strength', 'form', 'route'].reduce((s, k, i) => s + (a[k] && a[k] === b[k] ? 4 >> i : 0), 0);
export function classify(a, b) {
  const shared = [...new Set(a.ings.filter(i => b.ings.includes(i)))];
  if (!shared.length || a.id === b.id || a.flag || b.flag) return null;
  const related = why => ({ level: 'related', why: [why] });
  if (a.ings.join('+') !== b.ings.join('+')) return related(`المواد الفعالة غير متطابقة؛ المشترك: ${shared.join('، ')}`);
  if (a.route && b.route && a.route !== b.route) return related(`طريق الإعطاء مختلف: ${a.route} / ${b.route}`);
  const cmp = (label, x, y) => ({ label, state: !x || !y ? 'unknown' : x === y ? 'same' : 'diff', y });
  const same = k => !!a[k] && a[k] === b[k];
  const modified = a.release || b.release;
  const extra = a.src || b.src; // المصدر الإضافي لا يرقى إلى «تطابق قوي»
  const strong = !extra && a.ings.length === 1 && ['strength', 'form', 'route'].every(same) && !modified;
  // تحرر متماثل الاسم (أو غير مذكور) لا يثبت تماثله، لذا يبقى «غير معروف»
  const release = a.release === b.release ? { label: 'التحرر', state: 'unknown' } : { label: 'التحرر', state: 'diff', y: b.release ?? 'غير مذكور' };
  return { level: strong ? 'strong' : 'partial', checks: [cmp('التركيز', a.strength, b.strength), cmp('الشكل', a.form, b.form), cmp('الطريق', a.route, b.route), release,
    ...(extra ? [{ label: 'مصدر إضافي', state: 'unknown' }] : [])] };
}
export function rank(q, r) {
  const raw = q.trim().toLowerCase(), n = norm(q), names = [r.en, r.ar];
  if (names.some(x => x.toLowerCase() === raw)) return 1;
  if (names.some(x => norm(x) === n)) return 2;
  if (names.some(x => norm(x).startsWith(n))) return 3;
  const own = recordTokens(r);
  return tokens(q).every(t => own.some(o => o.startsWith(t))) ? 4 : 0;
}

export const hash = s => [...s].reduce((a, c) => (a * 33 + c.codePointAt(0)) >>> 0, 5381);
// هيكل صوتي: يتجاهل حروف المد والتكرار (بنادول = بانادول)
export const skeleton = t => norm(t).replace(/(?!^)[اويaeiouy]/g, '').replace(/(\p{L})\1+/gu, '$1');
// GS1 DataMatrix على العبوات الحديثة: نستخرج GTIN
export const gtinOf = raw => { const s = String(raw).replace(/^(\]d2)?\u001d?/, '').trim(); return s.match(/^01(\d{14})/)?.[1] ?? s; };
export const bcKey = s => String(s).replace(/^0+/, '');
export function search(rows, q) {
  const digits = norm(q).replace(/\s/g, ''), qt = tokens(q);
  if (/^\d{8,14}$/.test(digits)) return { exact: rows.filter(r => r.bc && bcKey(r.bc) === bcKey(digits)), similar: [] };
  if (/^\d{5,7}$/.test(digits)) return { exact: [], similar: rows.filter(r => r.bc?.includes(digits)).slice(0, 30) };
  if (!qt.length) return { exact: [], similar: [] };
  const exact = rows.filter(r => qt.every(t => r.tok.some(o => o.startsWith(t)))).map(r => [rank(q, r), r]).filter(x => x[0])
    .sort((a, b) => a[0] - b[0] || a[1].en.localeCompare(b[1].en)).map(x => x[1]);
  const qs = qt.map(skeleton);
  if (exact.length >= 20 || qs.some(s => s.length < 3)) return { exact, similar: [] };
  const seen = new Set(exact);
  const similar = rows.filter(r => !seen.has(r) && qs.every(s => (r.sk ??= tokens(`${r.en} ${r.ar}`).map(skeleton)).some(x => x.startsWith(s)))).slice(0, 30);
  if (!exact.length && !similar.length) return { exact, similar: fuzzy(rows, qt) };
  return { exact, similar };
}
export function packCount(r) {
  if (!/أقراص|كبسول|لبوس|أكياس|أمبول|فيال|فوار/.test(r.form ?? '')) return null;
  const m = r.en.toLowerCase().match(/(?<![\d./])(\d+)(?![\d.]|\s*(?:mg|mcg|gm?|iu|ml|%))\s*(?:[a-z.]+\s*){0,2}?(?:tabs?|tablets?|caps?|capsules?|supp|sachets?|amps?|ampoules?|vials?)(?![a-z])/);
  return m ? Number(m[1]) || null : null;
}
export const unitPrice = r => r.price && packCount(r) ? r.price / packCount(r) : null;
// الأرخص أولًا: سعر الوحدة المعروف، ثم سعر العبوة
export const byPrice = (a, b) => (unitPrice(a) === null) - (unitPrice(b) === null) || (unitPrice(a) ?? a.price ?? Infinity) - (unitPrice(b) ?? b.price ?? Infinity);
export function saving(base, alt) {
  const a = unitPrice(base), b = unitPrice(alt);
  return a && b && b < a ? Math.round((1 - b / a) * 100) : null;
}

export const money = n => `${Math.round(n * 100) / 100} ج.م`;
export const today = () => new Date().toLocaleDateString('en-CA');
export function parsePrices(csv) {
  const map = new Map();
  for (const line of String(csv).split(/\r?\n/)) {
    const [key, price, date] = line.split(',').map(x => x.trim());
    if (/^\d+$/.test(key) && Number(price) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date) && !(map.get(key)?.date > date)) map.set(key, { price: Number(price), date });
  }
  return map;
}
export function applyPrices(rows, map) {
  if (!map.size) return rows;
  const uses = new Map();
  for (const r of rows) if (r.bc) uses.set(r.bc, (uses.get(r.bc) ?? 0) + 1);
  return rows.map(r => {
    const p = map.get(String(r.id)) ?? (uses.get(r.bc) === 1 ? map.get(r.bc) : undefined);
    return p ? { ...r, price: p.price, old: r.price !== p.price ? r.price : r.old, priceDate: p.date } : r;
  });
}
// روابط الباركود: barcode,id,name (الاسم يمنع ربط منتج تغير رقمه)
export function parseLinks(csv) {
  const out = {};
  for (const line of String(csv).split(/\r?\n/)) {
    const [code = '', id = '', ...parts] = line.split(','), c = code.trim(), name = parts.join(',').trim(); // الفاصلة داخل الاسم تبقى كما هي
    if (/^\d{8,14}$/.test(c) && /^\d+$/.test(id.trim()) && name) out[c] = { id: Number(id), en: name };
  }
  return out;
}
export const linksCsv = links => ['barcode,id,name', ...Object.entries(links).map(([c, l]) => `${c},${l.id},${l.en}`)].join('\n');
export const validGtin = c => /^(\d{8}|\d{12,14})$/.test(c) && [...c].reverse().reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10 === 0;
export function duplicates(rows) {
  const map = new Map();
  for (const r of rows) for (const i of new Set(r.ings)) map.set(i, [...(map.get(i) ?? []), r.ar || r.en]);
  return [...map].filter(x => x[1].length > 1);
}
export function diffData(prev, next) {
  const before = new Map(prev.map(r => [r.id, r])), ids = new Set(next.map(r => r.id)), kept = next.filter(r => before.has(r.id));
  return { added: next.filter(r => !before.has(r.id)), removed: prev.filter(r => !ids.has(r.id)),
    renamed: kept.filter(r => before.get(r.id).en !== r.en), repriced: kept.filter(r => before.get(r.id).price !== r.price).map(r => ({ ...r, was: before.get(r.id).price })) };
}

// CSV بعلامات اقتباس (كما يصدّره Excel)، والسطر الأول أسماء الأعمدة
export function parseCsv(text) {
  const s = String(text).replace(/^\uFEFF/, ''), rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  const [head, ...body] = rows.filter(r => r.some(x => x.trim()));
  return head ? body.map(r => Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), (r[i] ?? '').trim()]))) : [];
}
const ALIASES = { name: 'commercial_name_en', arabic: 'commercial_name_ar', active: 'scientific_name', company: 'manufacturer', price: 'price_egp', category: 'drug_class' };
const SYNONYMS = { tablets: 'tab', tablet: 'tab', tabs: 'tab', capsules: 'cap', capsule: 'cap', caps: 'cap', suspension: 'susp', ampoules: 'amp', ampoule: 'amp', ampules: 'amp', amps: 'amp',
  suppositories: 'supp', suppository: 'supp', sachets: 'sachet', vials: 'vial', syp: 'syrup', gm: 'g' };
// مفتاح المنتج: الكلمات بلا ترتيب، والأرقام بترتيبها (5mg/10ml ليست 10mg/5ml)
export function productKey(name) {
  const parts = String(name ?? '').toLowerCase().replace(/f\.\s?c\.?/g, ' ').replace(/i\.\s?u\.?/g, 'iu').match(/[a-z\u0600-\u06ff]+|\d+(?:\.\d+)?/g) ?? [];
  const words = parts.filter(p => !/\d/.test(p)).map(p => SYNONYMS[p] ?? p).sort();
  return words.length || parts.length ? `${words.join(' ')}|${parts.filter(p => /\d/.test(p)).join(' ')}` : '';
}
// دمج مصدر ثانٍ: المصدر الأساسي له الأولوية، ولا تُملأ منه إلا الحقول الناقصة
export function mergeExtra(rows, extra, source) {
  const byName = new Map(rows.map(r => [productKey(r.en || r.ar), r])), byBc = new Map(rows.filter(r => r.bc).map(r => [r.bc, r])), ids = new Set(rows.map(r => r.id));
  const stats = { added: 0, matched: 0, skipped: 0 }, firstWord = s => String(s).toLowerCase().split(' ')[0];
  for (const raw of extra) {
    const v = k => raw[k] || raw[ALIASES[k]] || '';
    const name = (v('name') || v('arabic')).toLowerCase(), key = productKey(name), bc = v('barcode');
    if (!/[a-z\u0600-\u06ff]{3}/.test(name) || /cancell?ed|illegal/.test(name)) { stats.skipped++; continue; }
    const same = byBc.get(bc), found = byName.get(key) ?? (same && firstWord(same.en) === firstWord(name) ? same : undefined);
    if (found) {
      if (!found.ar) found.ar = v('arabic');
      if (!found.bc && bc) Object.assign(found, { bc, bcOk: validGtin(bc) });
      if (!found.price && Number(v('price')) > 0) found.price = Number(v('price'));
      if (!found.ings.length) found.ings = ingredients(v('active'));
      stats.matched++;
      continue;
    }
    let id = 1e7 + hash(key) % 9e7;
    while (ids.has(id)) id++;
    const record = { ...toRecord({ id, name, arabic: v('arabic'), active: v('active'), company: v('company'), price: v('price'), barcode: bc, barcode_valid: validGtin(bc) ? '1' : '0', description: v('category') }), src: source };
    rows.push(record); ids.add(id); byName.set(key, record); if (bc) byBc.set(bc, record);
    stats.added++;
  }
  return stats;
}

// الترتيب الأبجدي للبدائل: بالاسم الإنجليزي أو العربي
const nameIn = (r, lang) => (lang === 'ar' ? r.ar || r.en : r.en).trim();
export function letterOf(r, lang) {
  const c = nameIn(r, lang).charAt(0).toUpperCase().replace(/[أإآٱ]/, 'ا');
  return /\p{L}/u.test(c) ? c : '#';
}
export const byName = lang => (a, b) => nameIn(a, lang).localeCompare(nameIn(b, lang), lang);

// هل الفرق بين الكلمتين لا يتجاوز max (حذف أو إضافة أو تبديل حرف)
export function near(a, b, max) {
  let prev2, prev = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
    }
    if (Math.min(...cur) > max) return false;
    prev2 = prev; prev = cur;
  }
  return prev[b.length] <= max;
}
function fuzzy(rows, qt) {
  if (qt.some(t => t.length < 4 || /\d/.test(t))) return [];
  const memo = qt.map(() => new Map());
  const hit = (t, i, w) => { let v = memo[i].get(w); if (v === undefined) memo[i].set(w, v = near(t, w.slice(0, t.length), t.length > 6 ? 2 : 1) || near(t, w, 1)); return v; };
  return rows.filter(r => qt.every((t, i) => r.tok.some(w => hit(t, i, w)))).slice(0, 30);
}
// بدائل علاجية: نفس تصنيف المصدر بمادة مختلفة تمامًا (ليست قابلة للاستبدال)
export const therapeutic = (base, rows) => !base.cat || !base.ings.length ? [] : rows.filter(r => r.cat === base.cat && r.ings.length && !r.flag && sameRoute(base, r) && !r.ings.some(i => base.ings.includes(i)));
export const csv = table => '\uFEFF' + table.map(row => row.map(v => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; }).join(',')).join('\r\n');
