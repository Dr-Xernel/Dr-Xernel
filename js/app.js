import { gtinOf } from './core.js';
import { active, get, put, update } from './db.js';
import { h } from './dom.js';
import { scan } from './scan.js';
import { catalog, findByCode, list, resetCatalog, route, scanResult } from './views.js';
const $ = s => document.querySelector(s), view = $('#view'), status = $('#status'), input = $('#q');
let seq = 0, ready = false, timer;
const app = { rerender: () => render(), onRecent: t => { input.value = t; go(); } };
async function render(animate) {
  const mine = ++seq, [name, ...args] = location.hash.slice(1).split('/').map(decodeURIComponent);
  document.querySelectorAll('nav a').forEach(a => a.toggleAttribute('aria-current', a.hash.slice(1) === location.hash.slice(1)));
  try {
    if (!ready && !(await active())) return view.replaceChildren(h('p', {}, 'البحث متاح بعد اكتمال التجهيز.'));
    const nodes = await route(name, args, input.value, app);
    if (mine !== seq) return;
    view.replaceChildren(...nodes.flat(3).filter(Boolean));
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) view.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
  } catch (e) { console.error(e); view.replaceChildren(h('p', { className: 'warn' }, 'حدث خطأ: ' + e.message)); }
}
function go() {
  if (location.hash && location.hash !== '#') location.hash = ''; else render();
  scrollTo(0, 0);
}
async function suggest() {
  const q = input.value.trim().toLowerCase();
  if (q.length < 2) return $('#sug').replaceChildren();
  const names = new Set();
  for (const r of await catalog()) {
    const name = [r.en, r.ar].find(n => n.toLowerCase().startsWith(q));
    if (name) names.add(name.split(' ').slice(0, 2).join(' '));
    if (names.size === 8) break;
  }
  $('#sug').replaceChildren(...[...names].map(value => h('option', { value })));
}
$('#find').onclick = () => { scrollTo(0, 0); input.focus(); input.select(); };
input.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { go(); suggest(); }, 250); };
input.onchange = async () => { const q = input.value.trim(); if (q && !/^\d{8,14}$/.test(q)) await put('user', 'recent', [q, ...(await list('recent')).filter(x => x !== q)].slice(0, 10)); };
// قراءة واحدة تفتح الدواء مباشرة؛ أكثر من نتيجة أو لا شيء تظهر في البحث
async function openCode(code) {
  try {
    const { hits } = await findByCode(code);
    status.textContent = '';
    if (hits.length === 1) { input.value = ''; location.hash = '#d/' + hits[0].id; } else { input.value = code; go(); }
  } catch (e) { console.error(e); status.textContent = 'تعذر البحث عن الباركود.'; }
}
// أجهزة الليزر (USB/Bluetooth) تكتب الرقم ثم Enter
input.onkeydown = async e => {
  const code = gtinOf(input.value);
  if (e.key !== 'Enter' || !/^\d{8,14}$/.test(code)) return;
  e.preventDefault(); clearTimeout(timer);
  await openCode(code); input.select();
};
$('#scan').onclick = () => scan(scanResult, message => { status.textContent = message; });
async function load() {
  const say = (text, retry) => status.replaceChildren(text, ...(retry ? [h('button', { onclick: load }, 'إعادة المحاولة')] : []));
  try {
    let bar;
    const progress = (n, total) => {
      if (!bar) { say('تجهيز قاعدة الأدوية'); status.append(bar = h('progress', { ariaLabel: 'تجهيز البيانات' })); }
      if (total) Object.assign(bar, { max: total, value: n });
    };
    if (!(await active())) progress();
    await update(progress);
    say('');
    ready = true;
  } catch (e) {
    console.error(e);
    if (await active().catch(() => null)) say('تعمل بآخر نسخة محفوظة');
    else if (!location.protocol.startsWith('http')) say('لم تُحمّل قاعدة البيانات لأن التطبيق مفتوح كملف من الجهاز. افتحه من رابط https مثل GitHub Pages.');
    else say(`لم تُحمّل قاعدة البيانات: ${e.message} `, true);
  }
  resetCatalog();
  render();
  catalog().catch(e => console.warn(e)); // تجهيز البحث مسبقًا
}
const net = () => $('#net').hidden = navigator.onLine;
addEventListener('online', net); addEventListener('offline', net); addEventListener('hashchange', () => { render(true); scrollTo(0, 0); }); net();
const root = document.documentElement;
try { root.dataset.theme = localStorage.theme ?? ''; } catch (e) { console.warn(e); }
$('#theme').onclick = () => {
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.theme = root.dataset.theme; } catch (e) { console.warn(e); }
};
addEventListener('beforeinstallprompt', e => { e.preventDefault(); Object.assign($('#install'), { hidden: false, onclick: () => { e.prompt(); $('#install').hidden = true; } }); });
if ('serviceWorker' in navigator) {
  let asked = false;
  navigator.serviceWorker.register('sw.js').then(reg => {
    const offer = () => reg.waiting && navigator.serviceWorker.controller && Object.assign($('#update'), { hidden: false, onclick: () => { asked = true; reg.waiting.postMessage('skip'); } });
    offer(); reg.onupdatefound = () => reg.installing.addEventListener('statechange', offer);
  }).catch(e => console.error(e));
  navigator.serviceWorker.addEventListener('controllerchange', () => asked && location.reload());
}
async function badges() {
  for (const [name, href] of [['cart', '#lists'], ['order', '#l/order']]) {
    const link = $(`nav a[href="${href}"]`), n = ((await get('user', name)) ?? []).reduce((s, x) => s + x.qty, 0);
    link.dataset.count = n > 99 ? '99+' : n || '';
    link.setAttribute('aria-label', n ? `${link.textContent} (${n})` : link.textContent);
  }
}
new ResizeObserver(([entry]) => root.style.setProperty('--header', `${entry.target.offsetHeight}px`)).observe($('header'));
addEventListener('lists', () => badges().catch(e => console.warn(e)));
render(); load();
badges().catch(e => console.warn(e));
