// Manga sayfasının ortak parçaları: fırça başlık, simgeler, kapaksız serinin cildi.
import { h } from './dom.js';

const ICON = {
  kesfet: '<circle cx="12" cy="12" r="9"/><path d="m15.4 8.6-2 4.8-4.8 2 2-4.8z"/>',
  serilerim: '<path d="m12 3.6 9 4.4-9 4.4L3 8z"/><path d="m3 12.2 9 4.4 9-4.4M3 16.4l9 4.4 9-4.4"/>',
  profil: '<circle cx="12" cy="8" r="4.2"/><path d="M4 20.4c.5-4.4 3.5-6.6 8-6.6s7.5 2.2 8 6.6z"/>',
  arsiv: '<path d="M3.5 4h17v4.6h-17zM5 8.6h14V20H5zM9.6 12.6h4.8"/>',
  ara: '<circle cx="10.6" cy="10.6" r="6.6"/><path d="m15.5 15.5 5.5 5.5"/>',
  geri: '<path d="M14.5 5 7.5 12l7 7"/>',
  suz: '<path d="M4 7h10M18.5 7H20M4 17h1.5M10 17h10"/><circle cx="16.2" cy="7" r="2.2"/><circle cx="7.7" cy="17" r="2.2"/>',
};
export function icon(name) {
  const el = h('span', { class: 'glyph', 'aria-hidden': 'true' });
  el.innerHTML = `<svg viewBox="0 0 24 24">${ICON[name]}</svg>`;
  return el;
}

/** Sayfa başlığı: fırça yazısı ve altındaki tek hamle. */
export const brushTitle = (text) => h('h1', { class: 'brush-title' }, text);

/** Uzun adlar daha küçük yazılır ki fırça yazısı panele sığsın. */
export const lengthClass = (title) => (title.length > 38 ? ' very-long' : title.length > 20 ? ' long' : '');

/** Kapağı olmayan seri: kumaş ciltli, adı kapağına yazılmış kitap. */
export function clothCover(title) {
  let n = 7;
  for (const c of title) n = (n * 33 + c.codePointAt(0)) >>> 0;
  return h('span', { class: `cloth-cover cloth-${n % 5}` }, h('span', {}, title));
}
