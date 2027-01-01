// تقرير التغييرات: node scripts/diff-data.mjs old.json new.json
import { readFileSync } from 'node:fs';
import { diffData } from '../js/core.js';
const [prev, next] = process.argv.slice(2).map(p => JSON.parse(readFileSync(p, 'utf8')));
const d = diffData(prev, next);
const section = (title, rows, line) => [`\n## ${title}: ${rows.length}`, ...rows.slice(0, 100).map(r => `- ${r.id} ${line(r)}`)];
console.log(['# تغييرات قاعدة الأدوية', new Date().toISOString().slice(0, 10), ...section('مضافة', d.added, r => r.en), ...section('محذوفة', d.removed, r => r.en),
  ...section('تغيّر اسمها', d.renamed, r => r.en), ...section('تغيّر سعرها', d.repriced, r => `${r.en}: ${r.was} → ${r.price}`)].join('\n'));
if (d.removed.length > prev.length * 0.05) { console.error('اختفى أكثر من 5% من السجلات؛ أُوقف التحديث'); process.exit(1); }
