// الاستخدام: node scripts/build-data.mjs <مسار نسخة eg-drugs المستنسخة>
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mergeExtra, norm, parseCsv, toRecord } from '../js/core.js';
const src = process.argv[2];
if (!src) throw new Error('حدد مسار مستودع eg-drugs');
const json = p => JSON.parse(readFileSync(p, 'utf8'));
const raw = json(`${src}/data/eg_drugs.json`), fixes = json('data/corrections.json');
const REQUIRED = ['id', 'name', 'arabic', 'active', 'company', 'price', 'barcode', 'barcode_valid'];
if (!Array.isArray(raw) || !raw.every(r => REQUIRED.every(k => k in r))) throw new Error('تغيّر مخطط المصدر؛ أُوقف الاستيراد');
const rows = [], rejected = [], ids = new Set(), names = new Map();
for (const r of raw) {
  const reason = !Number(r.id) ? 'bad id' : ids.has(Number(r.id)) ? 'duplicate id' : !(r.name || r.arabic) ? 'no name' : null;
  if (reason) { rejected.push({ id: r.id, reason }); continue; }
  const rec = { ...toRecord(r), ...fixes[r.id] }; // التصحيحات اليدوية لها الأولوية حقلًا بحقل
  ids.add(rec.id); rows.push(rec);
  const key = `${norm(rec.en)}|${norm(rec.co)}`; names.set(key, [...(names.get(key) ?? []), rec.id]);
}
// مصادر إضافية مأذون باستخدامها: data/extra/*.csv
const extra = (existsSync('data/extra') ? readdirSync('data/extra') : []).filter(f => f.endsWith('.csv')).sort()
  .map(f => ({ file: f, ...mergeExtra(rows, parseCsv(readFileSync(`data/extra/${f}`, 'utf8')), f.slice(0, -4)) }));
const out = JSON.stringify(rows), sha256 = createHash('sha256').update(out).digest('hex');
const revision = execFileSync('git', ['-C', src, 'rev-parse', 'HEAD']).toString().trim();
const manifest = { version: sha256.slice(0, 12), sha256, count: rows.length, source_name: 'eg-drugs', source_url: 'https://github.com/mahmoudfalous/eg-drugs', source_revision: revision, license: 'CC BY 4.0', imported_at: new Date().toISOString(), verification_status: 'unverified' };
const count = f => rows.filter(f).length;
const report = { ...manifest, discovered: raw.length, imported: rows.length, rejected, duplicate_candidates: [...names.values()].filter(v => v.length > 1),
  missing: { arabic: count(r => !r.ar), ingredients: count(r => !r.ings.length), company: count(r => !r.co), price: count(r => !r.price), barcode: count(r => !r.bc), strength: count(r => !r.strength), form: count(r => !r.form), route: count(r => !r.route) },
  invalid_barcodes: count(r => r.bc && !r.bcOk), flagged: count(r => r.flag), extra };
writeFileSync('data/medicines.json', out);
writeFileSync('data/manifest.json', JSON.stringify(manifest, null, 1));
console.log(report.discovered, report.imported, rejected.length, report.duplicate_candidates.length, report.missing, report.invalid_barcodes, report.flagged, extra);
