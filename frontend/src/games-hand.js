// Eldeki kart: albümden ya da vitrinden alınan kart büyür, fareyle ya da parmakla eğilir, arkası çevrilir.
import { h, showDialog } from './dom.js';
import { today } from './model.js';
import { hoursOf, levelOf, nextTier, storyOf, TIERS } from './games-model.js';
import { BACK, calm, createCard, hoursText } from './games-card.js';
import { scoreField } from './score-field.js';

const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const PLACES = { planned: 'Sırada', active: 'Oynuyorum', done: 'Bitirdim' };

/** Puanın düzeni: üstte adı, altta sayı ve kaydırma çizgisi. */
export const scoreRow = ({ number, slide, name, wipe }) => h('div', { class: 'h-score', role: 'group', 'aria-label': 'Puanım' },
  h('div', { class: 'h-line' }, name, wipe), h('div', { class: 'h-rate' }, h('span', {}, number, h('span', { 'aria-hidden': 'true' }, '/ 10')), slide));

/**
 * actions: { change, edit, shelf(item), onShelf(item) }, info(item): { feats, number, playedAt, live }.
 * open(kayıt, sıra, { from, reveal }): sıra ileri geri gezilecek kayıtların numaraları; from kartın çıktığı öğe; reveal desteden çekilen kart kapalı gelir.
 */
export function createHand({ actions, info, onclose = () => {} }) {
  let item = null;
  let order = [];
  let list = [];
  const stage = h('div', { class: 'h-stage' });
  let card = null;

  const title = h('h2', { id: 'hand-title' });
  const about = h('p', { class: 'h-about' });
  const tier = h('strong', {});
  const next = h('span', {});
  const bar = h('i');
  const time = h('div', { class: 'h-hours' });
  const plus = h('button', { type: 'button', class: 'g-btn small', onclick: () => actions.change(item, { progress: hoursOf(item) + 1, updatedAt: Date.now() }) }, '+1 saat');
  const story = h('p', { class: 'h-story' });
  const places = h('div', { class: 'g-choice', role: 'group', 'aria-label': 'Kart nerede?' }, Object.entries(PLACES).map(([status, label]) => h('button', {
    type: 'button', 'data-status': status,
    onclick: () => { if (item.status !== status) actions.change(item, { status, finishedAt: status === 'done' ? today() : null, updatedAt: Date.now() }); },
  }, label)));
  const score = scoreField({ onchange: (rating) => { if (rating !== item.rating) actions.change(item, { rating }); }, arrange: scoreRow });
  const shelf = h('button', { type: 'button', class: 'g-btn', onclick: () => actions.shelf(item) });
  const flip = h('button', { type: 'button', class: 'g-btn main', onclick: () => turn() });
  const arrow = (by, label, path) => {
    const b = h('button', { type: 'button', class: 'h-arrow', 'aria-label': label, onclick: () => step(by) });
    b.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    return b;
  };
  const before = arrow(-1, 'Önceki kart', 'M15 5l-7 7 7 7');
  const after = arrow(1, 'Sonraki kart', 'M9 5l7 7-7 7');
  const panel = h('div', { class: 'h-panel' },
    h('div', { class: 'h-top' }, title, h('button', { type: 'button', class: 'g-close', 'aria-label': 'Kapat', onclick: () => dialog.close() }, '×')), about,
    h('div', { class: 'h-tier' }, h('div', { class: 'h-line' }, tier, next), h('span', { class: 'h-bar' }, bar)),
    h('div', { class: 'h-line' }, time, plus), story, places, score.el,
    h('div', { class: 'acts' }, flip, shelf, h('button', { type: 'button', class: 'g-link', onclick: () => { const it = item; dialog.close(); actions.edit(it); } }, 'Düzenle')));
  const dialog = h('dialog', {
    class: 'g-hand', 'aria-labelledby': 'hand-title',
    onclose: () => { dialog.remove(); item = null; onclose(); },
    onclick: (e) => { if (e.target === dialog || e.target === dialog.firstChild) dialog.close(); },
    onkeydown: (e) => {
      if (e.target.matches('input') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    },
  }, h('div', { class: 'h-room' }, h('div', { class: 'h-table' }, before, stage, after), panel));

  function turn(on) {
    card.flip(on);
    flip.textContent = card.flipped ? 'Önünü çevir' : 'Arkasını çevir';
  }

  function draw() {
    const known = info(item);
    const hours = hoursOf(item);
    const up = nextTier(hours);
    card.paint(item, known);
    title.textContent = item.title;
    about.textContent = [item.genre, item.creator].filter(Boolean).join(' · ');
    about.hidden = !about.textContent;
    tier.textContent = `${TIERS[levelOf(hours)].name} kart`;
    next.textContent = up ? `${up.name} için ${hoursText(up.left)} saat daha` : 'En üst seviye';
    bar.style.width = `${up ? up.percent : 100}%`;
    time.replaceChildren(hoursText(hours), h('small', {}, known.live ? 'saat, Steam’den' : 'saat'));
    plus.hidden = known.live;
    const percent = storyOf(item);
    story.hidden = percent === null;
    story.textContent = percent === 99 && hours >= item.total ? 'Ortalama bitirme süresini doldurdun.' : `Ortalama bitirme süresinin %${percent} kadarını oynadın.`;
    for (const b of places.children) b.setAttribute('aria-pressed', String(b.dataset.status === item.status));
    if (score.value !== item.rating) score.value = item.rating;
    shelf.textContent = actions.onShelf(item) ? 'Vitrinden al' : 'Vitrine koy';
    const at = order.indexOf(item.id);
    before.disabled = at <= 0;
    after.disabled = at < 0 || at === order.length - 1;
  }

  /** Yeni kartı masaya koyar. */
  function deal(id) {
    item = list.find((i) => i.id === id);
    card = createCard({ onpress: () => turn(), rear: true, follow: stage });
    card.el.style.setProperty('--mx', 28);
    card.el.style.setProperty('--my', 26);
    stage.replaceChildren(card.el);
    score.value = item.rating;
    draw();
    turn(false);
    // Işık kartın üstünden bir kez süzülür, sonra fareyi izler.
    requestAnimationFrame(() => requestAnimationFrame(() => { card.el.style.setProperty('--mx', 66); card.el.style.setProperty('--my', 40); }));
  }
  function step(by) {
    const id = order[order.indexOf(item.id) + by];
    if (!id) return;
    deal(id);
    if (!calm.matches) card.el.animate([{ transform: `translateX(${by * 46}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: OUT });
  }

  return {
    get id() { return item?.id ?? null; },
    open(id, ids, items, { from, reveal } = {}) {
      list = items;
      order = ids;
      deal(id);
      document.body.append(dialog);
      showDialog(dialog);
      flip.focus({ preventScroll: true });
      if (calm.matches) return;
      const to = card.el.getBoundingClientRect();
      if (from) {
        const a = from.getBoundingClientRect();
        card.el.animate([{ transform: `translate(${a.left + a.width / 2 - to.left - to.width / 2}px,${a.top + a.height / 2 - to.top - to.height / 2}px) scale(${a.width / to.width})` }, { transform: 'none' }], { duration: 460, easing: OUT });
      }
      if (!reveal) return;
      // Desteden çekilen kart sırtı dönük gelir, sonra açılır.
      const sleeve = h('span', { class: 'gc-sleeve' });
      sleeve.innerHTML = BACK;
      card.rear.append(sleeve);
      card.body.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg)', offset: 0.45 }, { transform: 'rotateY(0deg)' }], { duration: 1300, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' })
        .finished.catch(() => {}).then(() => { sleeve.remove(); card.shine(); });
    },
    update(items) {
      list = items;
      if (!item) return;
      item = items.find((i) => i.id === item.id);
      if (item) draw(); else dialog.close();
    },
    close: () => dialog.close(),
  };
}
