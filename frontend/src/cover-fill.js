import { h } from './dom.js';
import { matchSeries, needsMatch } from './latest.js';
import { errorText } from './manga-series.js';

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Katalog yoğunsa bekleyip yeniden dener. */
async function match(item) {
  for (let tries = 0; ; tries++) {
    try {
      return await matchSeries(item);
    } catch (e) {
      if (!e.busy || tries === 2) throw e;
      await wait(11000);
    }
  }
}

/** Elle eklenen serilerin kapağını ve bilgilerini tek seferde getiren şerit. redraw: bilgi değişince çağrılır. */
export function createCoverFill(actions, redraw) {
  let step = null; // Sürerken { done, total }
  let missed = []; // Katalogda bulunamayan kayıtların kimlikleri
  let error = null;

  async function run(items) {
    const before = [];
    step = { done: 0, total: items.length };
    missed = missed.filter((id) => !items.some((i) => i.id === id));
    error = null;
    redraw();
    try {
      for (const item of items) {
        const series = await match(item);
        const old = series && actions.fill(item.id, series);
        if (old) before.push(old);
        else if (!series) missed.push(item.id);
        step.done++;
        redraw();
      }
    } catch (e) {
      console.error(e);
      error = e;
    }
    step = null;
    redraw();
    if (before.length) actions.filled(before);
  }

  return {
    /** Listeye göre gösterilecek şerit; söylenecek bir şey yoksa null. */
    view(list) {
      if (step) {
        return h('div', { class: 'fill' }, h('p', { role: 'status' }, `Kapaklar geliyor: ${step.done} / ${step.total}`),
          h('div', { class: 'qi', 'aria-hidden': 'true' }, h('i', { style: `width:${(step.done / step.total) * 100}%` })));
      }
      const waiting = list.filter(needsMatch);
      const lost = list.filter((i) => missed.includes(i.id) && !i.source);
      if (!waiting.length && !lost.length) return null;
      return h('div', { class: 'fill' },
        waiting.length > 0 && h('p', {}, error ? errorText(error) : waiting.length === 1 ? `“${waiting[0].title}” kapaksız duruyor.` : `${waiting.length} serin kapaksız duruyor.`),
        waiting.length > 0 && h('button', { type: 'button', class: 'line-btn', 'data-key': 'fill', onclick: () => run(waiting) }, error ? 'Tekrar dene' : waiting.length === 1 ? 'Kapağını getir' : 'Hepsinin kapağını getir'),
        lost.length > 0 && h('p', {}, 'Katalogda bulunamadı: ', lost.flatMap((i, n) => [n ? ', ' : '', h('button', { type: 'button', class: 'as-link', 'data-key': `lost-${i.id}`, onclick: () => actions.edit(i) }, i.title)]), '. Adına basıp özgün ya da İngilizce adını yazarsan kapağı gelir.'));
    },
  };
}
