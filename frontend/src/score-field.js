import { h } from './dom.js';
import { readScore } from './music-model.js';


/** Şarkıdaki düzen: solda büyük sayı, sağda adı ve kaydırma çizgisi. */
const songLayout = ({ number, slide, name, wipe }) => h('div', { class: 'm-score', role: 'group', 'aria-label': 'Puanım', 'aria-live': 'off' },
  h('span', { class: 'm-num' }, number, h('span', { 'aria-hidden': 'true' }, '/ 10')),
  h('div', {}, h('div', {}, name, wipe), slide));

/**
 * 10 üzerinden küsuratlı puan: sayıyı yazarak ya da kaydırarak verilir, 0 puansız demektir.
 * oninput her değişiklikte, onchange yalnızca puan kesinleşince çağrılır. arrange parçaları ekrana dizer.
 */
export function scoreField({ label = 'Puanım', wrong = '0-10 arası yaz, örneğin 7.4', oninput = () => {}, onchange = () => {}, arrange = songLayout } = {}) {
  let score = 0;
  const number = h('input', { type: 'text', inputmode: 'decimal', maxlength: 4, autocomplete: 'off', placeholder: '–', 'aria-label': `${label}, 10 üzerinden` });
  const slide = h('input', { type: 'range', min: 0, max: 10, step: 0.1, 'aria-label': `${label}: kaydırarak ver` });
  const name = h('span', { role: 'status' });
  const wipe = h('button', { type: 'button', class: 'm-link', onclick: () => { slide.focus(); settle(0); } }, 'Puanı sil');

  function draw(typed) {
    if (!typed) number.value = score ? String(score) : '';
    number.setCustomValidity('');
    slide.value = score;
    slide.style.setProperty('--v', score / 10);
    slide.setAttribute('aria-valuetext', score ? `10 üzerinden ${score}` : 'Puan yok');
    slide.classList.toggle('none', !score);
    if (name.textContent !== label) name.textContent = label;
    name.classList.remove('bad');
    wipe.hidden = !score;
  }
  function settle(next) {
    score = next;
    draw();
    oninput();
    onchange(score);
  }
  slide.addEventListener('input', () => { score = Number(slide.value); draw(); oninput(); });
  slide.addEventListener('change', () => settle(Number(slide.value)));
  number.addEventListener('focus', () => number.select());
  number.addEventListener('input', () => {
    const next = readScore(number.value);
    if (next === null) { number.setCustomValidity(wrong); return; }
    score = next;
    draw(true);
    oninput();
  });
  number.addEventListener('change', () => {
    const next = readScore(number.value);
    if (next !== null) { settle(next); return; }
    // Formda yanlış yazı yerinde kalır ve kaydetmeyi durdurur; şarkı ekranında son geçerli puana döner.
    if (!number.form) draw();
    name.textContent = wrong;
    name.classList.add('bad');
    wipe.hidden = true;
  });
  number.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !number.form) number.blur();
  });

  draw();
  return {
    el: arrange({ number, slide, name, wipe }),
    get value() { return score; },
    set value(next) { score = next; draw(); },
    focus: () => slide.focus(),
    /** Yanlış yazılmış puan varsa oraya gider. */
    check() { if (number.validity.valid) return true; number.focus(); return false; },
  };
}
