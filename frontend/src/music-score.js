import { h } from './dom.js';
import { readScore } from './music-model.js';

const WRONG = '0-10 arası yaz, örneğin 7.4';

/** 10 üzerinden küsuratlı puan: sayıyı yazarak ya da kaydırarak verilir, 0 puansız demektir. onchange yalnızca puan kesinleşince çağrılır. */
export function scoreField({ onchange = () => {} } = {}) {
  let score = 0;
  const number = h('input', { type: 'text', inputmode: 'decimal', maxlength: 4, autocomplete: 'off', placeholder: '–', 'aria-label': 'Puanım, 10 üzerinden' });
  const slide = h('input', { type: 'range', min: 0, max: 10, step: 0.1, 'aria-label': 'Puanı kaydırarak ver' });
  const name = h('span', { role: 'status' });
  const wipe = h('button', { type: 'button', class: 'm-link', onclick: () => { slide.focus(); settle(0); } }, 'Puanı sil');

  function draw(typed) {
    if (!typed) number.value = score ? String(score) : '';
    number.setCustomValidity('');
    slide.value = score;
    slide.style.setProperty('--v', score / 10);
    slide.setAttribute('aria-valuetext', score ? `10 üzerinden ${score}` : 'Puan yok');
    name.textContent = 'Puanım';
    name.classList.remove('bad');
    wipe.hidden = !score;
  }
  function settle(next) {
    score = next;
    draw();
    onchange(score);
  }
  slide.addEventListener('input', () => { score = Number(slide.value); draw(); });
  slide.addEventListener('change', () => settle(Number(slide.value)));
  number.addEventListener('focus', () => number.select());
  number.addEventListener('input', () => {
    const next = readScore(number.value);
    if (next === null) { number.setCustomValidity(WRONG); return; }
    score = next;
    draw(true);
  });
  number.addEventListener('change', () => {
    const next = readScore(number.value);
    if (next !== null) { settle(next); return; }
    // Formda yanlış yazı yerinde kalır ve kaydetmeyi durdurur; şarkı ekranında son geçerli puana döner.
    if (!number.form) draw();
    name.textContent = WRONG;
    name.classList.add('bad');
    wipe.hidden = true;
  });
  number.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !number.form) number.blur();
  });

  draw();
  return {
    el: h('div', { class: 'm-score', role: 'group', 'aria-label': 'Puanım', 'aria-live': 'off' },
      h('span', { class: 'm-num' }, number, h('span', { 'aria-hidden': 'true' }, '/ 10')),
      h('div', {}, h('div', {}, name, wipe), slide)),
    get value() { return score; },
    set value(next) { score = next; draw(); },
  };
}
