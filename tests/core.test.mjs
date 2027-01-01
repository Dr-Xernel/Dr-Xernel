import test from 'node:test';
import assert from 'node:assert/strict';
import { byName, letterOf, closeness, mergeExtra, parseCsv, applyPrices, diffData, duplicates, linksCsv, parseLinks, parsePrices, validGtin, categoryAr, gtinOf, classify, packCount, saving, search, norm, rank, toRecord } from '../js/core.js';
// سجلات اختبار مصطنعة، ليست بيانات أدوية حقيقية
const t = (id, name, active = 'testol') => toRecord({ id, name, arabic: 'أختبار', active });
const level = (a, b) => classify(a, b)?.level;
const base = t(1, 'a 500 mg 20 tabs');
test('تطبيع العربية والأرقام', () => assert.equal(norm('أَدْويـــة  ٥٠٠'), 'ادويه 500'));
test('تصنيف البدائل', () => {
  assert.equal(level(base, t(2, 'b 500mg 10 tablets')), 'strong');
  assert.equal(level(base, t(3, 'c 250 mg tabs')), 'partial');
  assert.equal(level(base, t(4, 'd 500 mg caps')), 'partial');
  assert.equal(level(base, t(5, 'e 500 mg xr tabs')), 'partial');
  assert.equal(level(base, t(6, 'f 500 mg supp')), 'related');
  assert.equal(level(base, t(7, 'g 500 mg tabs', 'testol+other')), 'related');
  assert.equal(level(base, t(8, 'h 500 mg tabs', 'another')), undefined);
});
test('المركبات لا تكون تطابقًا قويًا', () => assert.equal(level(t(1, 'a 500/5 mg tabs', 'x+y'), t(2, 'b 500/5 mg tabs', 'y+x')), 'partial'));
test('التركيز الملتبس غير معروف', () => { assert.equal(t(1, 'a 10/20 mg tabs').strength, null); assert.equal(t(2, 'a 100 mg syrup').strength, null); });
test('ترتيب البحث', () => { assert.equal(rank('a 500 mg 20 tabs', base), 1); assert.equal(rank('testo', base), 4); assert.equal(rank('zzz', base), 0); });
test('التصنيف العربي', () => assert.deepEqual(['antihypertensive.ace', 'peptic ulcer.anti-histamine.h2 antagonist', 'cough drugs', 'anti-diabetic.sensitizers.biguanide', 'analgesic', ''].map(categoryAr), ['ضغط', 'باطنة', 'كحة', 'سكر', 'مسكنات', 'غير مصنف']));
test('بحث متسامح: بنادول تجد بانادول كمتشابه', () => {
  const rows = [{ ...t(1, 'panadol 500 mg 24 tabs'), ar: 'بانادول' }].map(r => ({ ...r, tok: ['panadol', 'بانادول'] }));
  assert.equal(search(rows, 'بنادول').similar.length, 1);
});
test('عدد العبوة والتوفير', () => {
  assert.equal(packCount(t(1, 'a 500 mg 20 f.c.tabs')), 20);
  assert.equal(packCount(t(2, 'a 500 mg tabs')), null);
  assert.equal(saving({ ...t(1, 'a 10 tabs'), price: 20 }, { ...t(2, 'b 20 tabs'), price: 20 }), 50);
});
test('GTIN وصفر البادئة', () => {
  assert.equal(gtinOf('\u001d01062210000032952117AB'), '06221000003295');
  assert.equal(search([{ ...t(1, 'a tabs'), bc: '6221000003295', tok: [] }], '06221000003295').exact.length, 1);
});
test('الأسعار: الأحدث يفوز ويُهمل غير الصالح', () => {
  const map = parsePrices('key,price,date\n1,10,2026-01-01\n1,12,2026-02-01\n1,-5,2026-03-01\n1,9,2025-01-01');
  const [r] = applyPrices([{ id: 1, price: 8 }], map);
  assert.deepEqual([r.price, r.old, r.priceDate], [12, 8, '2026-02-01']);
});
test('روابط الباركود ورقم التحقق', () => {
  const links = { '6221000003295': { id: 1, en: 'a, b' } };
  assert.deepEqual(parseLinks(linksCsv(links)), links);
  assert.equal(validGtin('6221000003295'), true); assert.equal(validGtin('6221000003296'), false);
});
test('تكرار المادة والتغييرات', () => {
  assert.equal(duplicates([t(1, 'a'), t(2, 'b')]).length, 1);
  const d = diffData([t(1, 'a'), t(2, 'b')], [t(1, 'a2'), t(3, 'c')]);
  assert.deepEqual([d.added.length, d.removed.length, d.renamed.length], [1, 1, 1]);
});
test('دمج مصدر ثانٍ دون تكرار', () => {
  const rows = [t(1, 'alpha 5 mg tabs')];
  const stats = mergeExtra(rows, parseCsv('name,arabic,barcode\nALPHA 5 MG TABS,ألفا,6221000003295\n"beta, plus syrup",,\n,,'), 'extra');
  assert.deepEqual([stats.added, stats.matched, rows.length, rows[0].bc, rows[1].en], [1, 1, 2, '6221000003295', 'beta, plus syrup']);
});
test('مفتاح المنتج والمصدر الإضافي', () => {
  const rows = [t(1, 'alpha 5mg/10ml 20 tabs')];
  const stats = mergeExtra(rows, parseCsv('name\n20 ALPHA 5 MG/10 ML TABLETS\nalpha 10mg/5ml 20 tabs\nbeta (cancelled)\n9999999999RR'), 'x');
  assert.deepEqual([stats.matched, stats.added, stats.skipped], [0, 2, 2]);
  const same = mergeExtra(rows, parseCsv('name\nalpha 5 mg/10 ml 20 tablets'), 'x');
  assert.equal(same.matched, 1);
  assert.equal(classify(t(1, 'a 500 mg tabs'), { ...t(2, 'b 500 mg tabs'), src: 'x' }).level, 'partial');
});
test('ترتيب القرب', () => {
  const base = t(1, 'a 500 mg tabs');
  assert.ok(closeness(base, t(2, 'b 500 mg caps')) > closeness(base, t(3, 'c 250 mg tabs')));
});
test('شارات المقارنة', () => {
  const { checks } = classify(t(1, 'a 500 mg tabs'), t(2, 'b 250 mg xr tabs'));
  assert.deepEqual(checks.map(c => c.state), ['diff', 'same', 'same', 'diff']);
});
test('الترتيب الأبجدي وحرف البداية', () => {
  const rows = [{ en: 'zeta', ar: 'أب' }, { en: '1 2 3', ar: 'ون' }, { en: 'alpha', ar: 'بروفين' }];
  assert.deepEqual([...rows].sort(byName('en')).map(r => r.en), ['1 2 3', 'alpha', 'zeta']);
  assert.deepEqual(rows.map(r => letterOf(r, 'en')), ['Z', '#', 'A']);
  assert.equal(letterOf(rows[0], 'ar'), 'ا');
});
test('أخطاء الإملاء والباركود الجزئي والبدائل العلاجية', async () => {
  const { therapeutic, csv } = await import('../js/core.js');
  const rows = [{ ...t(1, 'panadol tabs'), bc: '6221000003295', tok: ['panadol'], cat: 'c' }];
  assert.equal(search(rows, 'panadl').exact.length + search(rows, 'panadl').similar.length, 1);
  assert.equal(search(rows, 'pnaadol').similar.length, 1);
  assert.equal(search(rows, '000329').similar.length, 1);
  assert.equal(therapeutic(rows[0], [{ ...t(2, 'b tabs', 'other'), cat: 'c' }]).length, 1);
  assert.ok(csv([['=1']]).includes("'=1"));
});
