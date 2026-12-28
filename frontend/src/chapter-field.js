import { h } from './dom.js';
import { checkChapter } from './latest.js';

const fmt = new Intl.NumberFormat('tr-TR');

/**
 * Bölüm sayacı: −, sayı, + ve son bölüme göre ilerleme çizgisi. Çıkmamış bölüm girilirse uyarır.
 * free: bu seride sınır kapalı mı; onFree(kapalı) tercih değişince çağrılır ve sınırı limit() ile yeniler.
 * Dönen: { el, value(), set(n), limit(n, free), check() }. check() geçersizse kutuya odaklanır ve false verir.
 */
export function chapterField({ value = '', last = null, free = false, onFree, label = 'Kaldığım bölüm' }) {
  let confirmed = null; // "Yeni çıktı" denen bölüm
  const input = h('input', { type: 'number', name: 'progress', min: 0, max: 100000, step: 'any', inputmode: 'decimal', placeholder: '0', value, 'aria-label': label, 'aria-describedby': 'chapter-note', oninput: draw });
  const of = h('span', { class: 'of' });
  const fill = h('i', {});
  const track = h('div', { class: 'ink-track', 'aria-hidden': 'true' }, fill);
  const note = h('div', { class: 'chapter-note', id: 'chapter-note', 'aria-live': 'polite' });
  const minus = h('button', { type: 'button', class: 'round', 'aria-label': 'Bir bölüm geri', onclick: () => set(Math.max(0, Math.ceil(now()) - 1)) }, '−');
  const plus = h('button', { type: 'button', class: 'round', 'aria-label': 'Bir bölüm ileri', onclick: () => set(Math.floor(now()) + 1) }, '+');
  const now = () => Number(input.value) || 0;
  const state = () => (confirmed === now() ? 'ok' : checkChapter(now(), last));

  function set(n) {
    input.value = String(n);
    draw();
  }
  function draw() {
    input.style.width = `${Math.max(2, input.value.length || 1) + 0.6}ch`;
    minus.disabled = now() <= 0;
    plus.disabled = last !== null && now() >= last;
    of.textContent = last === null ? '. bölüm' : `/ ${fmt.format(last)}`;
    track.hidden = last === null;
    if (last !== null) fill.style.width = `${Math.min(100, (now() / last) * 100)}%`;
    const problem = state();
    el.classList.toggle('bad', problem !== 'ok');
    note.replaceChildren(...{
      ok: free ? [h('p', {}, 'Bu seride bölüm sınırı kapalı.'), h('button', { type: 'button', class: 'quiet', onclick: () => onFree(false) }, 'Sınırı aç')] : [],
      new: [h('p', {}, `Bildiğim son bölüm ${fmt.format(last)}.`),
        h('button', { type: 'button', class: 'quiet', onclick: () => { confirmed = now(); draw(); } }, `${fmt.format(now())}. bölüm yeni çıktı`)],
      over: [h('p', {}, `${fmt.format(now())}. bölüm henüz çıkmadı. Bu serinin son bölümü ${fmt.format(last)}.`)],
    }[problem], ...(problem === 'ok' ? [] : [h('button', { type: 'button', class: 'quiet', onclick: () => { set(last); input.focus(); } }, `${fmt.format(last)} yap`),
      problem === 'over' && h('button', { type: 'button', class: 'quiet', onclick: () => onFree(true) }, 'Bu sayı yanlış, sınırı kapat')].filter(Boolean)));
  }

  const el = h('div', { class: 'chapter-field' },
    h('span', { class: 'field-name', 'aria-hidden': 'true' }, label),
    h('div', { class: 'counter' }, minus, input, of, plus), track, note);
  draw();
  return {
    el, set,
    value: () => input.value,
    limit(n, off = false) { last = n; free = off; draw(); },
    check() {
      if (!input.reportValidity()) return false;
      if (state() === 'ok') return true;
      input.focus();
      return false;
    },
  };
}
