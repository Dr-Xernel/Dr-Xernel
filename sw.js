// غيّر رقم النسخة عند أي تعديل في ملفات التطبيق
const CACHE = 'xernel-shell-v26';
const SHELL = ['./', 'index.html', 'css/main.css', 'js/app.js', 'js/db.js', 'js/core.js', 'js/dom.js', 'js/scan.js', 'js/tools.js', 'assets/brand/logo.webp', ...['search', 'cart', 'order', 'compare', 'more', 'theme', 'scan'].map(n => `assets/icon/${n}.webp`), 'js/views.js',
  ...['arabic', 'latin'].flatMap(n => [400, 700].map(w => `assets/fonts/${n}-${w}.woff2`)), 'manifest.webmanifest',
  ...['icon', 'maskable'].flatMap(n => [192, 512].map(s => `assets/icons/${n}-${s}.png`))];
addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('xernel-') && n !== CACHE).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener('message', e => e.data === 'skip' && skipWaiting());
addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/data/')) return;
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) ?? (e.request.mode === 'navigate' ? c.match('index.html') : fetch(e.request))));
});
