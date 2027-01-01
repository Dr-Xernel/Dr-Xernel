// مسح متواصل: الكاميرا تبقى مفتوحة وتظهر بطاقة كل دواء تحتها
import { gtinOf } from './core.js';
import { h } from './dom.js';
const WANTED = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'data_matrix'];
async function detector() {
  const supported = (await BarcodeDetector.getSupportedFormats?.()) ?? WANTED;
  return new BarcodeDetector({ formats: WANTED.filter(f => supported.includes(f)) });
}
const read = async (reader, source) => (await reader.detect(source)).map(c => gtinOf(c.rawValue)).find(c => /^\d{8,14}$/.test(c));
function beep(audio) {
  navigator.vibrate?.(90);
  if (!audio) return;
  const tone = audio.createOscillator();
  tone.frequency.value = 1500; tone.connect(audio.destination); tone.start(); tone.stop(audio.currentTime + 0.1);
}
export async function scan(show, onError) {
  if (document.querySelector('.scanner')) return;
  if (!('BarcodeDetector' in window)) return onError('هذا المتصفح لا يدعم قراءة الباركود. اكتب الرقم في البحث.');
  const audio = window.AudioContext && new AudioContext();
  const result = h('div', { className: 'result' }), stage = h('div', { className: 'stage' });
  let stream, last = '';
  const close = () => {
    box.remove(); stream?.getTracks().forEach(t => t.stop()); audio?.close();
    removeEventListener('hashchange', close); document.removeEventListener('visibilitychange', close);
  };
  const box = h('div', { className: 'scanner' }, stage, result, h('button', { onclick: close }, 'إغلاق'));
  result.onclick = e => { if (e.target.closest('a')) close(); };
  const found = async code => {
    if (code === last) return;
    last = code; beep(audio);
    result.replaceChildren(...(await show(code)).filter(Boolean));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) result.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
  };
  addEventListener('hashchange', close);
  document.body.append(box);
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); }
  catch (e) {
    console.warn(e);
    const input = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      try {
        const code = await read(await detector(), await createImageBitmap(input.files[0]));
        last = '';
        if (code) await found(code); else result.replaceChildren(h('p', {}, 'لم أجد باركود في الصورة.'));
      } catch (err) { console.error(err); result.replaceChildren(h('p', {}, 'تعذرت قراءة الصورة.')); }
    } });
    input.setAttribute('capture', 'environment');
    stage.append(h('p', {}, 'المسح الفوري غير متاح هنا. يعمل من رابط https مع السماح بالكاميرا.'), input, h('button', { onclick: () => input.click() }, 'التقط صورة للباركود'));
    return;
  }
  if (!box.isConnected) return stream.getTracks().forEach(t => t.stop());
  document.addEventListener('visibilitychange', close);
  const video = h('video', { srcObject: stream, muted: true, playsInline: true });
  stage.append(h('div', { className: 'finder' }, video, h('i')));
  try {
    await video.play();
    const reader = await detector();
    while (box.isConnected) {
      const code = await read(reader, video);
      if (code && box.isConnected) await found(code);
      await new Promise(done => setTimeout(done, 120));
    }
  } catch (e) { console.error(e); if (box.isConnected) { close(); onError('تعذر تشغيل قارئ الباركود.'); } }
}
